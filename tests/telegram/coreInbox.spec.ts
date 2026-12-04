import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { BotClient } from "@/lib/tgbot/store";

// Пересылка апдейтов бота в ядро autopost-core (темы директа Instagram в группе менеджеров).
// База, сторона клиента и сеть подменены: тест не ходит ни в Supabase, ни в Telegram, ни в ядро.

const h = vi.hoisted(() => ({
  // Задачи `after()`: в тесте копим и выполняем руками — так видно, что пересылка идёт ПОСЛЕ ответа.
  afterTasks: [] as (() => unknown)[],
  getClientByTopic: vi.fn(),
  getClient: vi.fn(),
  updateClient: vi.fn(),
  handleClientCallback: vi.fn(),
}));

vi.mock("next/server", async (importOriginal) => {
  const mod = await importOriginal<typeof import("next/server")>();
  return { ...mod, after: (fn: () => unknown) => void h.afterTasks.push(fn) };
});
vi.mock("@/lib/supabase", () => ({
  createServerClient: () => {
    throw new Error("в тесте базы нет");
  },
}));
vi.mock("@/lib/tgbot/store", () => ({
  getClientByTopic: h.getClientByTopic,
  getClient: h.getClient,
  updateClient: h.updateClient,
  upsertClient: vi.fn(),
  logMessage: vi.fn(async () => null),
  createDraft: vi.fn(async () => null),
  updateDraft: vi.fn(),
  claimDraft: vi.fn(async () => null),
  supersedePendingDrafts: vi.fn(async () => []),
}));
vi.mock("@/lib/tgbot/flows", () => ({
  handleStart: vi.fn(),
  handleClientMessage: vi.fn(),
  handleClientCallback: h.handleClientCallback,
}));

import { POST } from "@/app/api/telegram-webhook/route";
import { coreUpdatesUrl, CORE_MISSED_MESSAGE, CORE_MISSED_CALLBACK } from "@/lib/tgbot/coreInbox";

const INBOX = -100777;
const SECRET = "test-webhook-secret";
const CORE_URL = "https://core.test/api/v1/telegram/updates";
const LEAD = "6f1c2a4e-1111-4222-8333-944455556666";

let coreStatus = 202;
let coreDown = false;

const fetchMock = vi.fn(async (input: unknown, _init?: RequestInit) => {
  const url = String(input);
  if (url.startsWith("https://api.telegram.org/")) return Response.json({ ok: true, result: { message_id: 999 } });
  if (url.startsWith("https://core.test/") || url.startsWith("https://alt.test/")) {
    if (coreDown) throw new Error("ECONNREFUSED");
    return Response.json(coreStatus < 300 ? { ok: true } : { error: "сбой ядра" }, { status: coreStatus });
  }
  throw new Error(`тест не ждал запроса: ${url}`);
});

/** Вызовы Bot API: метод и тело. */
function tgCalls(method?: string) {
  return fetchMock.mock.calls
    .filter(([u]) => String(u).startsWith("https://api.telegram.org/"))
    .map(([u, init]) => ({ method: String(u).split("/").pop()!, body: JSON.parse(String(init?.body)) }))
    .filter((c) => !method || c.method === method);
}

/** Запросы в ядро: адрес, заголовки, тело. */
function coreCalls() {
  return fetchMock.mock.calls
    .filter(([u]) => !String(u).startsWith("https://api.telegram.org/"))
    .map(([u, init]) => ({
      url: String(u),
      headers: init?.headers as Record<string, string>,
      body: JSON.parse(String(init?.body)),
    }));
}

async function runAfter() {
  const tasks = h.afterTasks.splice(0);
  await Promise.all(tasks.map((t) => t()));
}

async function webhook(update: Record<string, unknown>) {
  const res = await POST(
    new NextRequest("http://localhost/api/telegram-webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": SECRET },
      body: JSON.stringify(update),
    }),
  );
  expect(res.status).toBe(200);
  await runAfter();
}

let seq = 1000;
function topicMessage(extra: Record<string, unknown> = {}) {
  return {
    update_id: ++seq,
    message: {
      message_id: seq,
      message_thread_id: 55,
      is_topic_message: true,
      chat: { id: INBOX, type: "supergroup" },
      from: { id: 42, is_bot: false, first_name: "Коля" },
      date: 1_764_800_000,
      text: "Здравствуйте! Посчитаем под ключ до Владивостока.",
      ...extra,
    },
  };
}

function callback(data: string, chatId = INBOX) {
  return {
    update_id: ++seq,
    callback_query: {
      id: `cq${seq}`,
      data,
      from: { id: 42, first_name: "Коля" },
      message: { message_id: 7, chat: { id: chatId } },
    },
  };
}

function botClient(p: Partial<BotClient> = {}): BotClient {
  return {
    chat_id: 501, first_name: "Иван", last_name: null, username: null, lang: "ru", source: null,
    car_id: null, car_name: null, part_number: null, country: null, budget: null, timeframe: null,
    step: null, topic_id: 55, header_message_id: 11, status: "in_work", taken_by: "Коля", blocked: false,
    created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z", last_client_msg_at: null,
    last_manager_msg_at: null, ack_at: null, manager_reminded_at: null, offered_at: null, followup_sent_at: null,
    ...p,
  };
}

beforeEach(() => {
  coreStatus = 202;
  coreDown = false;
  h.afterTasks.length = 0;
  fetchMock.mockClear();
  h.getClientByTopic.mockReset().mockResolvedValue(null);
  h.getClient.mockReset().mockResolvedValue(null);
  h.updateClient.mockReset().mockResolvedValue(undefined);
  h.handleClientCallback.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "T");
  vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("TELEGRAM_INBOX_CHAT_ID", String(INBOX));
  vi.stubEnv("TELEGRAM_CHAT_ID", "111");
  vi.stubEnv("TELEGRAM_WORK_CHAT_ID", "");
  vi.stubEnv("AUTOPOST_LEADS_URL", "https://core.test/api/v1/leads");
  vi.stubEnv("AUTOPOST_TELEGRAM_UPDATES_URL", "");
  vi.stubEnv("AUTOPOST_API_KEY", "test-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("адрес ядра для апдейтов", () => {
  it("из AUTOPOST_LEADS_URL берётся только origin", () => {
    expect(coreUpdatesUrl({ AUTOPOST_LEADS_URL: "https://post.dkmatrix.com/api/v1/leads" }))
      .toBe("https://post.dkmatrix.com/api/v1/telegram/updates");
    expect(coreUpdatesUrl({ AUTOPOST_LEADS_URL: " http://localhost:3000/api/v1/leads?x=1 " }))
      .toBe("http://localhost:3000/api/v1/telegram/updates");
  });

  it("AUTOPOST_TELEGRAM_UPDATES_URL главнее", () => {
    expect(coreUpdatesUrl({
      AUTOPOST_TELEGRAM_UPDATES_URL: "https://alt.test/hook",
      AUTOPOST_LEADS_URL: "https://post.dkmatrix.com/api/v1/leads",
    })).toBe("https://alt.test/hook");
  });

  it("нет адреса или он мусорный — null", () => {
    expect(coreUpdatesUrl({})).toBeNull();
    expect(coreUpdatesUrl({ AUTOPOST_LEADS_URL: "  ", AUTOPOST_TELEGRAM_UPDATES_URL: "" })).toBeNull();
    expect(coreUpdatesUrl({ AUTOPOST_LEADS_URL: "post.dkmatrix.com/api/v1/leads" })).toBeNull();
    expect(coreUpdatesUrl({ AUTOPOST_LEADS_URL: "mailto:a@b.c" })).toBeNull();
  });
});

describe("вебхук: сообщения в группе менеджеров", () => {
  it("тема не клиента бота — апдейт целиком в ядро с ключом, после ответа Telegram", async () => {
    const update = topicMessage();
    const res = await POST(
      new NextRequest("http://localhost/api/telegram-webhook", {
        method: "POST",
        headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": SECRET },
        body: JSON.stringify(update),
      }),
    );
    expect(res.status).toBe(200);
    // До `after` в ядро ничего не ушло: вебхук не ждёт ядро.
    expect(coreCalls()).toHaveLength(0);
    await runAfter();

    expect(h.getClientByTopic).toHaveBeenCalledWith(55);
    const calls = coreCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(CORE_URL);
    expect(calls[0].headers.Authorization).toBe("Bearer test-key");
    expect(calls[0].body).toEqual(update);
    expect(tgCalls()).toHaveLength(0);
  });

  it.each([
    ["фото", { text: undefined, photo: [{ file_id: "small" }, { file_id: "big", file_size: 1000 }], caption: "Вот авто" }],
    ["голосовое", { text: undefined, voice: { file_id: "voice1", duration: 3 } }],
    ["видео", { text: undefined, video: { file_id: "vid1", mime_type: "video/mp4" } }],
    ["документ", { text: undefined, document: { file_id: "doc1", mime_type: "application/pdf" } }],
    ["опрос (ядро само скажет, что в директ не уходит)", { text: undefined, poll: { id: "p1", question: "?" } }],
  ])("%s в чужой теме — тоже в ядро, file_id как есть", async (_name, extra) => {
    const update = topicMessage(extra);
    await webhook(update);
    const calls = coreCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toEqual(JSON.parse(JSON.stringify(update)));
  });

  it("тема клиента бота — сообщение уходит клиенту, в ядро нет", async () => {
    h.getClientByTopic.mockResolvedValue(botClient());
    await webhook(topicMessage());
    expect(coreCalls()).toHaveLength(0);
    const copies = tgCalls("copyMessage");
    expect(copies).toHaveLength(1);
    expect(copies[0].body).toMatchObject({ chat_id: 501, from_chat_id: INBOX });
  });

  it("сообщение бота — ни клиенту, ни в ядро, базу не трогаем", async () => {
    await webhook(topicMessage({ from: { id: 8000, is_bot: true, first_name: "KMOTORS_form_bot" } }));
    expect(h.getClientByTopic).not.toHaveBeenCalled();
    expect(coreCalls()).toHaveLength(0);
    expect(tgCalls()).toHaveLength(0);
  });

  it("анонимный админ группы — в ядро уходит, как обычный менеджер", async () => {
    await webhook(topicMessage({
      from: { id: 1087968824, is_bot: true, first_name: "Group", username: "GroupAnonymousBot" },
      sender_chat: { id: INBOX, type: "supergroup" },
    }));
    expect(coreCalls()).toHaveLength(1);
  });

  it("анонимный админ в теме клиента бота — сообщение уходит клиенту", async () => {
    h.getClientByTopic.mockResolvedValue(botClient());
    await webhook(topicMessage({
      from: { id: 1087968824, is_bot: true, first_name: "Group", username: "GroupAnonymousBot" },
      sender_chat: { id: INBOX, type: "supergroup" },
    }));
    expect(tgCalls("copyMessage")).toHaveLength(1);
    expect(coreCalls()).toHaveLength(0);
  });

  it("от имени чужого канала — не менеджер, никуда", async () => {
    await webhook(topicMessage({
      from: { id: 136817688, is_bot: true, first_name: "Channel" },
      sender_chat: { id: -1009999999999, type: "channel" },
    }));
    expect(h.getClientByTopic).not.toHaveBeenCalled();
    expect(coreCalls()).toHaveLength(0);
  });

  it("заметка «!» и сообщение вне темы — в ядро не уходят", async () => {
    await webhook(topicMessage({ text: "! клиент думает до пятницы" }));
    await webhook(topicMessage({ message_thread_id: undefined, is_topic_message: undefined }));
    expect(coreCalls()).toHaveLength(0);
    expect(tgCalls()).toHaveLength(0);
  });

  it("служебное сообщение в теме (закреп) — никуда", async () => {
    await webhook(topicMessage({ text: undefined, pinned_message: { message_id: 1 } }));
    expect(h.getClientByTopic).not.toHaveBeenCalled();
    expect(coreCalls()).toHaveLength(0);
  });

  it("AUTOPOST_TELEGRAM_UPDATES_URL главнее адреса лидов", async () => {
    vi.stubEnv("AUTOPOST_TELEGRAM_UPDATES_URL", "https://alt.test/api/v1/telegram/updates");
    await webhook(topicMessage());
    expect(coreCalls().map((c) => c.url)).toEqual(["https://alt.test/api/v1/telegram/updates"]);
  });

  it.each([
    ["ядро ответило 503", () => { coreStatus = 503; }],
    ["ядро недоступно", () => { coreDown = true; }],
  ])("%s — строка в лог и заметка в ту же тему ответом на сообщение", async (_name, breakCore) => {
    breakCore();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const update = topicMessage();
    await webhook(update);
    expect(coreCalls()).toHaveLength(1);
    expect(error).toHaveBeenCalled();
    expect(String(error.mock.calls[0][0])).not.toContain("test-key");
    const notes = tgCalls("sendMessage");
    expect(notes).toHaveLength(1);
    expect(notes[0].body).toMatchObject({
      chat_id: String(INBOX),
      text: CORE_MISSED_MESSAGE,
      message_thread_id: 55,
      reply_to_message_id: update.message.message_id,
    });
  });
});

describe("вебхук: кнопки", () => {
  it("«ls:» из группы — в ядро как есть; KMotors не отвечает и не пишет «Нет доступа»", async () => {
    const update = callback(`ls:${LEAD}:calc`);
    await webhook(update);
    const calls = coreCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toEqual(update);
    expect(tgCalls("answerCallbackQuery")).toHaveLength(0);
    expect(tgCalls()).toHaveLength(0);
  });

  it("«ls:» не из группы менеджеров — как раньше: в ядро нет, «⛔ Нет доступа»", async () => {
    await webhook(callback(`ls:${LEAD}:calc`, 12345));
    expect(coreCalls()).toHaveLength(0);
    const answers = tgCalls("answerCallbackQuery");
    expect(answers).toHaveLength(1);
    expect(answers[0].body.text).toBe("⛔ Нет доступа");
  });

  it("«ls:», а ядро не приняло — всплывашка, чтобы кнопка не крутилась", async () => {
    coreStatus = 500;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const update = callback(`ls:${LEAD}:deal`);
    await webhook(update);
    const answers = tgCalls("answerCallbackQuery");
    expect(answers).toHaveLength(1);
    expect(answers[0].body).toMatchObject({ callback_query_id: update.callback_query.id, text: CORE_MISSED_CALLBACK });
  });

  it("«m:» — статус клиента бота, как раньше; в ядро нет", async () => {
    h.getClient.mockResolvedValue(botClient({ status: "new", taken_by: null }));
    await webhook(callback("m:take:501"));
    expect(coreCalls()).toHaveLength(0);
    expect(h.updateClient).toHaveBeenCalledWith(501, expect.objectContaining({ status: "in_work", taken_by: "Коля" }));
    const answers = tgCalls("answerCallbackQuery");
    expect(answers).toHaveLength(1);
    expect(answers[0].body.text).toContain("в работе");
  });

  it("«m:» не из группы — «⛔ Нет доступа», как раньше", async () => {
    await webhook(callback("m:take:501", 12345));
    expect(h.updateClient).not.toHaveBeenCalled();
    expect(tgCalls("answerCallbackQuery")[0].body.text).toBe("⛔ Нет доступа");
  });

  it("«b:» — сторона клиента, как раньше; в ядро нет", async () => {
    const update = callback("b:menu", 501);
    await webhook(update);
    expect(h.handleClientCallback).toHaveBeenCalledOnce();
    expect(h.handleClientCallback.mock.calls[0][0]).toMatchObject({ id: update.callback_query.id, data: "b:menu" });
    expect(coreCalls()).toHaveLength(0);
  });
});

describe("без AUTOPOST_API_KEY", () => {
  it("ни сообщения, ни кнопки в ядро не уходят; в лог одна строка", async () => {
    vi.stubEnv("AUTOPOST_API_KEY", "");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await webhook(topicMessage());
    await webhook(callback(`ls:${LEAD}:calc`));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
  });

  it("и без адреса тоже молчит, в теме заметок нет", async () => {
    vi.stubEnv("AUTOPOST_LEADS_URL", "");
    await webhook(topicMessage());
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
