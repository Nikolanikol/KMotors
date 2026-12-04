// Пересылка апдейтов бота в autopost-core — «одно окно» директа Instagram (04.12.2026).
//
// Ядро ведёт в той же группе менеджеров («K-Axis · Заявки клиентов») свои темы «IG · @ник» —
// переписку из директа Instagram — и пишет туда ТЕМ ЖЕ ботом. Вебхук у бота один, и он здесь,
// у KMotors, поэтому всё, что относится к темам ядра, KMotors передаёт ядру как есть:
//
//   сообщение в теме, где нет клиента бота (`handleInboxMessage` в inbox.ts)  → ядру;
//   кнопка этапа лида «ls:<лид>:<этап>» из группы (вебхук, до гейта isAdmin) → ядру.
//
// Чья тема — решает ядро: свои темы оно знает (tg_inbox_topics), чужие и служебные молча
// пропускает, апдейт с тем же update_id второй раз не разбирает. Поэтому если база KMotors не
// ответила и клиент «не нашёлся», пересылка безвредна: тему клиента бота ядро не тронет.
//
// Куда: AUTOPOST_TELEGRAM_UPDATES_URL, а если её нет — origin AUTOPOST_LEADS_URL +
// /api/v1/telegram/updates. Тело — апдейт Telegram целиком (с update_id), ключ —
// AUTOPOST_API_KEY (тот же, что у лидов). Ядро отвечает 202 сразу, разбирает потом.
// Нет ключа или адреса — не шлём ничего, одна строка в лог за процесс.
//
// Модуль не бросает и не задерживает вебхук: отправка — после ответа Telegram (`after`).
// Не дошло — строка в лог и заметка в тему, где менеджер ждёт отправки; для кнопки —
// всплывашка, иначе она крутилась бы без ответа. На нажатие, которое ядро приняло,
// KMotors НЕ отвечает: answerCallbackQuery делает ядро.

import { after } from "next/server";
import { telegramChatId } from "@/lib/telegramChats";
import { send, answerCallback } from "./api";

const TIMEOUT_MS = 15_000;
const UPDATES_PATH = "/api/v1/telegram/updates";

export const CORE_MISSED_MESSAGE = "⚠️ Ядро не получило сообщение — ответьте из приложения Instagram";
export const CORE_MISSED_CALLBACK = "⚠️ Ядро не получило нажатие — попробуйте ещё раз";

/** Апдейт Telegram как пришёл в вебхук: update_id, message | callback_query и всё остальное. */
export type TgUpdate = Record<string, unknown>;

/** Переменные окружения (process.env или подмена в тесте); читаются AUTOPOST_TELEGRAM_UPDATES_URL и AUTOPOST_LEADS_URL. */
export type CoreUpdatesEnv = Record<string, string | undefined>;

/**
 * Адрес приёма апдейтов в ядре. Чистая функция от переменных:
 * AUTOPOST_TELEGRAM_UPDATES_URL — как есть; иначе origin из AUTOPOST_LEADS_URL
 * (`https://post.dkmatrix.com/api/v1/leads` → `https://post.dkmatrix.com/api/v1/telegram/updates`);
 * ни того ни другого или адрес не http(s) — null.
 */
export function coreUpdatesUrl(env: CoreUpdatesEnv = process.env): string | null {
  const explicit = env.AUTOPOST_TELEGRAM_UPDATES_URL?.trim();
  if (explicit) return explicit;
  const leads = env.AUTOPOST_LEADS_URL?.trim();
  if (!leads) return null;
  try {
    const u = new URL(leads);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.origin + UPDATES_PATH;
  } catch {
    return null;
  }
}

export type CoreDelivery = "off" | "ok" | "failed";

let offLogged = false;

/** POST апдейта в ядро. "off" — пересылка не настроена; "failed" — ядро не приняло. Не бросает. */
export async function postUpdateToCore(update: TgUpdate): Promise<CoreDelivery> {
  const url = coreUpdatesUrl();
  const key = process.env.AUTOPOST_API_KEY?.trim();
  if (!url || !key) {
    if (!offLogged) {
      offLogged = true;
      console.warn("[tgbot] пересылка в ядро выключена: нет AUTOPOST_API_KEY или адреса (AUTOPOST_TELEGRAM_UPDATES_URL / AUTOPOST_LEADS_URL)");
    }
    return "off";
  }
  const id = String(update.update_id ?? "?");
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(update),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return "ok";
    const data = (await res.json().catch(() => null)) as { error?: unknown } | null;
    console.error(`[tgbot] апдейт ${id} в ядро: ${res.status} ${String(data?.error ?? "").slice(0, 200)}`);
  } catch (e) {
    console.error(`[tgbot] апдейт ${id} в ядро упал:`, (e as Error)?.message);
  }
  return "failed";
}

/** Сказать менеджеру, что ядро апдейт не получило, — там, где он ждёт результата. */
async function reportMissed(update: TgUpdate): Promise<void> {
  const cq = update.callback_query as { id?: string } | undefined;
  if (cq?.id) {
    await answerCallback(cq.id, CORE_MISSED_CALLBACK);
    return;
  }
  const m = update.message as { message_id?: number; message_thread_id?: number; is_topic_message?: boolean } | undefined;
  const inbox = telegramChatId("inbox");
  if (!inbox || !m?.is_topic_message || !m.message_thread_id) return;
  await send(inbox, CORE_MISSED_MESSAGE, undefined, {
    message_thread_id: m.message_thread_id,
    ...(m.message_id ? { reply_to_message_id: m.message_id } : {}),
  });
}

/** Отправить в ядро; не дошло — сказать менеджеру. Не бросает: `tg` и `postUpdateToCore` не бросают. */
export async function deliverToCore(update: TgUpdate): Promise<CoreDelivery> {
  const r = await postUpdateToCore(update);
  if (r === "failed") await reportMissed(update);
  return r;
}

/** Переслать после ответа Telegram: ядро не задерживает вебхук. */
export function forwardToCore(update: TgUpdate): void {
  try {
    after(() => deliverToCore(update));
  } catch {
    // Вне запроса (скрипт, тест) `after` бросает — шлём фоном, deliverToCore не бросает.
    void deliverToCore(update);
  }
}
