import { afterEach, describe, expect, it, vi } from "vitest";
import { decide, isQuietForManagers, isGoodTimeForClients, isOffHours } from "@/lib/tgbot/reminders";
import { normalizePartNumber } from "@/lib/tgbot/partNumber";
import { botLangFrom } from "@/lib/tgbot/texts";
import { sourceLabel, DIRECT_SOURCE } from "@/lib/tgbot/source";
import { buildCoreLead, buyerWants, sendLeadToCore } from "@/lib/tgbot/coreLeads";
import type { BotClient } from "@/lib/tgbot/store";

// 2026-11-27 07:00 UTC = 16:00 KST, 10:00 MSK — день для всех.
const DAY = new Date("2026-11-27T07:00:00Z");
const ago = (min: number, from = DAY) => new Date(from.getTime() - min * 60_000).toISOString();

function client(p: Partial<BotClient> = {}): BotClient {
  return {
    chat_id: 1, first_name: "Иван", last_name: null, username: null, lang: "ru", source: null,
    car_id: null, car_name: null, part_number: null, country: null, budget: null, timeframe: null,
    step: null, topic_id: 10, header_message_id: 11, status: "new", taken_by: null, blocked: false,
    created_at: ago(120), updated_at: ago(1), last_client_msg_at: null, last_manager_msg_at: null,
    ack_at: null, manager_reminded_at: null, offered_at: null, followup_sent_at: null,
    ...p,
  };
}

describe("напоминание менеджеру", () => {
  it("клиент ждёт 31 минуту без ответа — напомнить", () => {
    expect(decide(client({ last_client_msg_at: ago(31) }), DAY).remindManager).toBe(true);
  });

  it("ждёт 20 минут — рано", () => {
    expect(decide(client({ last_client_msg_at: ago(20) }), DAY).remindManager).toBe(false);
  });

  it("менеджер ответил после клиента — не напоминать", () => {
    expect(decide(client({ last_client_msg_at: ago(60), last_manager_msg_at: ago(50) }), DAY).remindManager).toBe(false);
  });

  it("уже напомнили после этого сообщения — второй раз не дёргать", () => {
    expect(decide(client({ last_client_msg_at: ago(60), manager_reminded_at: ago(25) }), DAY).remindManager).toBe(false);
  });

  it("клиент написал снова после напоминания — новое напоминание", () => {
    expect(decide(client({ last_client_msg_at: ago(40), manager_reminded_at: ago(90) }), DAY).remindManager).toBe(true);
  });

  it("сообщение старше суток — не ждёт, не дёргаем", () => {
    expect(decide(client({ last_client_msg_at: ago(25 * 60) }), DAY).remindManager).toBe(false);
  });

  it("закрытая заявка и заблокировавший бота — тишина", () => {
    expect(decide(client({ last_client_msg_at: ago(60), status: "deal" }), DAY).remindManager).toBe(false);
    expect(decide(client({ last_client_msg_at: ago(60), blocked: true }), DAY).remindManager).toBe(false);
  });

  it("ночь по Корее — молчим до утра", () => {
    const night = new Date("2026-11-27T16:00:00Z"); // 01:00 KST
    expect(isQuietForManagers(night)).toBe(true);
    expect(decide(client({ last_client_msg_at: ago(60, night) }), night).remindManager).toBe(false);
  });
});

describe("дожим клиенту", () => {
  it("сутки после карточки, клиент молчит, менеджер не писал — один дожим", () => {
    expect(decide(client({ offered_at: ago(25 * 60), last_client_msg_at: ago(25 * 60) }), DAY).followup).toBe(true);
  });

  it("меньше суток — рано", () => {
    expect(decide(client({ offered_at: ago(20 * 60), last_client_msg_at: ago(20 * 60) }), DAY).followup).toBe(false);
  });

  it("уже отправляли — больше никогда", () => {
    expect(decide(client({ offered_at: ago(48 * 60), followup_sent_at: ago(24 * 60) }), DAY).followup).toBe(false);
  });

  it("клиент писал после карточки — живой диалог, бот не лезет", () => {
    expect(decide(client({ offered_at: ago(30 * 60), last_client_msg_at: ago(26 * 60) }), DAY).followup).toBe(false);
  });

  it("менеджер уже общался — бот не лезет", () => {
    expect(decide(client({ offered_at: ago(30 * 60), last_manager_msg_at: ago(29 * 60) }), DAY).followup).toBe(false);
  });

  it("позже недели — не пишем", () => {
    expect(decide(client({ offered_at: ago(8 * 24 * 60) }), DAY).followup).toBe(false);
  });

  it("ночь по Москве — не пишем клиенту", () => {
    const night = new Date("2026-11-27T22:00:00Z"); // 01:00 MSK
    expect(isGoodTimeForClients(night)).toBe(false);
    expect(decide(client({ offered_at: ago(25 * 60, night) }), night).followup).toBe(false);
  });
});

describe("автоответ в нерабочее время", () => {
  const SAT = new Date("2026-11-28T03:00:00Z"); // суббота 12:00 KST
  const NIGHT = new Date("2026-11-27T16:00:00Z"); // пятница 01:00 KST

  it("рабочий день, день по Корее — не нерабочее время", () => {
    expect(isOffHours(DAY)).toBe(false);
    expect(decide(client({ last_client_msg_at: ago(40) }), DAY).offhoursAck).toBe(false);
  });

  it("выходной и ночь — нерабочее время", () => {
    expect(isOffHours(SAT)).toBe(true);
    expect(isOffHours(NIGHT)).toBe(true);
  });

  it("клиент ждёт 40 минут в субботу — один автоответ", () => {
    expect(decide(client({ last_client_msg_at: ago(40, SAT) }), SAT).offhoursAck).toBe(true);
  });

  it("уже ответили после этого сообщения — второй раз нет", () => {
    expect(decide(client({ last_client_msg_at: ago(60, SAT), offhours_ack_at: ago(20, SAT) }), SAT).offhoursAck).toBe(false);
  });

  it("менеджер ответил — автоответ не нужен", () => {
    expect(decide(client({ last_client_msg_at: ago(60, SAT), last_manager_msg_at: ago(50, SAT) }), SAT).offhoursAck).toBe(false);
  });

  it("ждёт меньше 30 минут — рано", () => {
    expect(decide(client({ last_client_msg_at: ago(10, SAT) }), SAT).offhoursAck).toBe(false);
  });
});

describe("номер детали", () => {
  it.each([
    ["26300-35505", "2630035505"],
    ["2630035505", "2630035505"],
    [" 86511 d9000 ", "86511D9000"],
    ["58101-2PA70", "581012PA70"],
  ])("%s → %s", (raw, flat) => {
    expect(normalizePartNumber(raw)).toBe(flat);
  });

  it.each(["привет", "HELLO WORLD", "Kia Sportage", "12345", "KMHJ381ABMU123456"])("не номер: %s", (raw) => {
    expect(normalizePartNumber(raw)).toBeNull();
  });
});

describe("язык бота", () => {
  it("русскоязычный СНГ — ru, остальные и пустой код — en", () => {
    expect(botLangFrom("ru")).toBe("ru");
    expect(botLangFrom("kk")).toBe("ru");
    expect(botLangFrom("uz")).toBe("ru");
    expect(botLangFrom("en-US")).toBe("en");
    expect(botLangFrom("ka")).toBe("en");
    expect(botLangFrom(undefined)).toBe("en");
  });
});

describe("откуда пришёл клиент (?start=)", () => {
  it("пустой параметр — написал боту сам", () => {
    expect(sourceLabel(null)).toBe(DIRECT_SOURCE);
    expect(sourceLabel("")).toBe(DIRECT_SOURCE);
  });

  it("сайт: машину и деталь шапка показывает отдельно, уточнение не дублируем", () => {
    expect(sourceLabel("car_41234567")).toBe("кнопка Telegram на машине");
    expect(sourceLabel("sold_41234567")).toBe("страница проданной машины");
    expect(sourceLabel("part_2630035505")).toBe("страница запчасти");
    expect(sourceLabel("website")).toBe("плавающая кнопка сайта");
  });

  it("соцсети AXIS, с роликом после «_» и без", () => {
    expect(sourceLabel("ig")).toBe("Instagram");
    expect(sourceLabel("tt")).toBe("TikTok");
    expect(sourceLabel("yt")).toBe("YouTube");
    expect(sourceLabel("th")).toBe("Threads");
    expect(sourceLabel("tg")).toBe("группа Telegram");
    expect(sourceLabel("ig_morning")).toBe("Instagram · morning");
    expect(sourceLabel("TT_k5_vs_drom")).toBe("TikTok · k5_vs_drom");
  });

  it("незнакомая метка видна как есть, а не прячется под «написал боту сам»", () => {
    expect(sourceLabel("test")).toBe("ссылка с меткой «test»");
  });
});

describe("лид в CRM ядра", () => {
  it("метка /start идёт как есть, только поля контракта", () => {
    const lead = buildCoreLead(client({ chat_id: 777, username: "ivan_k", source: "tt_morning", country: "RU", car_name: "Kia K5" }));
    expect(lead).toEqual({
      source: "bot", external_ref: "tg:777", channel: "telegram",
      username: "ivan_k", display_name: "Иван", source_label: "tt_morning",
    });
  });

  it("пустая метка, ник и имя не отправляются", () => {
    const lead = buildCoreLead(client({ first_name: "  ", username: null, source: "" }));
    expect(lead).toEqual({ source: "bot", external_ref: "tg:1", channel: "telegram" });
    expect(Object.keys(lead)).not.toContain("source_label");
  });

  it("имя обрезается до 40 знаков, @ у ника снимается", () => {
    const lead = buildCoreLead(client({ first_name: "А".repeat(60), username: "@ivan" }));
    expect(lead.display_name).toHaveLength(40);
    expect(lead.username).toBe("ivan");
  });

  it("анкета: покупатель и ответы кнопками без эмодзи", () => {
    const c = client({ source: "ig", country: "RU", budget: "b2", timeframe: "1m" });
    expect(buildCoreLead(c, { segment: "buyer", wants: buyerWants(c) })).toEqual({
      source: "bot", external_ref: "tg:1", channel: "telegram", display_name: "Иван", source_label: "ig",
      segment: "buyer", wants: "Подбор с менеджером: Россия, бюджет 1,5–2,5 млн ₽, срок: в течение месяца",
    });
  });

  it("анкета по машине: бюджет не спрашивали", () => {
    expect(buyerWants(client({ car_id: "41234567", car_name: "Kia K5 2022", country: "KG", timeframe: "now" })))
      .toBe("По машине Kia K5 2022: Киргизия, срок: готов покупать сейчас");
  });

  describe("отправка", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it("без AUTOPOST_LEADS_URL или ключа — спит, запроса нет", async () => {
      vi.stubEnv("AUTOPOST_LEADS_URL", "");
      vi.stubEnv("AUTOPOST_API_KEY", "k");
      const fetchSpy = vi.fn();
      vi.stubGlobal("fetch", fetchSpy);
      await sendLeadToCore(buildCoreLead(client()));
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("сбой сети не бросает", async () => {
      vi.stubEnv("AUTOPOST_LEADS_URL", "https://core.test/api/v1/leads");
      vi.stubEnv("AUTOPOST_API_KEY", "k");
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNRESET")));
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      await expect(sendLeadToCore(buildCoreLead(client()))).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledOnce();
    });
  });
});
