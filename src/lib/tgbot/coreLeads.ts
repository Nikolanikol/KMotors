// Лид в CRM autopost-core (раздел «Лиды» AXIS): POST {AUTOPOST_LEADS_URL} с ключом
// AUTOPOST_API_KEY. Решение владельца 03.12.2026 — каждый, кто пришёл в бот, виден и в CRM.
//
//   /start        → лид с меткой ссылки (`source_label` — параметр как есть, площадку ядро
//                   выводит само: ig_morning → Instagram);
//   анкета готова → тот же лид дополняется: `segment: "buyer"` и `wants` — ответы кнопками.
//
// Повтор с тем же `external_ref` (`tg:<id>`) дубль не создаёт: ядро заполняет только пустые
// поля лида. Личных данных не шлём: ни телефона, ни почты, ни документов — только id,
// ник, имя и ответы кнопками. Набор полей задан здесь явно, ничего «из клиента целиком».
//
// Нет любой из переменных — молча выходим (функция спит, пока не заданы в Coolify).
// Модуль не бросает и не задерживает клиента: отправка — после ответа Telegram (`after`).

import { after } from "next/server";
import type { BotClient } from "./store";
import { labelOf, COUNTRIES, BUDGETS, TIMEFRAMES } from "./texts";

const TIMEOUT_MS = 4_000;

export interface CoreLead {
  source: "bot";
  external_ref: string;
  channel: "telegram";
  username?: string;
  display_name?: string;
  source_label?: string;
  segment?: "buyer";
  wants?: string;
}

/** Тело запроса из данных бота. Чистая функция: только перечисленные поля. */
export function buildCoreLead(
  c: Pick<BotClient, "chat_id" | "username" | "first_name" | "source">,
  extra: { segment?: "buyer"; wants?: string | null } = {},
): CoreLead {
  const lead: CoreLead = { source: "bot", external_ref: `tg:${c.chat_id}`, channel: "telegram" };
  const username = (c.username ?? "").trim().replace(/^@/, "").slice(0, 100);
  if (username) lead.username = username;
  const name = (c.first_name ?? "").trim().slice(0, 40).trim();
  if (name) lead.display_name = name;
  const label = (c.source ?? "").trim();
  if (label) lead.source_label = label;
  if (extra.segment) lead.segment = extra.segment;
  const wants = (extra.wants ?? "").trim().slice(0, 1000);
  if (wants) lead.wants = wants;
  return lead;
}

/** Подпись кнопки без эмодзи впереди: «🇷🇺 Россия» → «Россия». */
function plain(label: string): string {
  return label.replace(/^[^\p{L}\p{N}]+/u, "").trim();
}

/** `wants` по ответам анкеты: «Подбор с менеджером: Россия, бюджет 1,5–2,5 млн ₽, срок: в течение месяца». */
export function buyerWants(c: Pick<BotClient, "car_id" | "car_name" | "country" | "budget" | "timeframe">): string {
  const car = c.car_name || (c.car_id ? `№${c.car_id}` : null);
  const timeframe = c.timeframe ? plain(labelOf(TIMEFRAMES, c.timeframe, "ru")) : null;
  const answers = [
    c.country && plain(labelOf(COUNTRIES, c.country, "ru")),
    c.budget && `бюджет ${plain(labelOf(BUDGETS, c.budget, "ru"))}`,
    timeframe && `срок: ${timeframe.charAt(0).toLowerCase()}${timeframe.slice(1)}`,
  ].filter(Boolean);
  const head = car ? `По машине ${car}` : "Подбор с менеджером";
  return answers.length ? `${head}: ${answers.join(", ")}` : head;
}

/** POST в ядро. Без переменных — тихо выходит; ошибки — одной строкой в лог, без ключа. */
export async function sendLeadToCore(body: CoreLead): Promise<void> {
  const url = process.env.AUTOPOST_LEADS_URL;
  const key = process.env.AUTOPOST_API_KEY;
  if (!url || !key) return;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: unknown } | null;
      console.warn(`[tgbot] лид в CRM ядра: ${res.status} ${String(data?.error ?? "").slice(0, 200)}`);
    }
  } catch (e) {
    console.warn("[tgbot] лид в CRM ядра упал:", (e as Error)?.message);
  }
}

/** Отправить после ответа Telegram: CRM не задерживает ни клиента, ни вебхук. */
export function queueLeadToCore(body: CoreLead): void {
  try {
    after(() => sendLeadToCore(body));
  } catch {
    // Вне запроса (скрипт, тест) `after` бросает — шлём фоном, sendLeadToCore не бросает.
    void sendLeadToCore(body);
  }
}
