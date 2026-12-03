// Откуда клиент пришёл в бот — параметр deep-link `t.me/KMOTORS_form_bot?start=<параметр>`.
//
// `handleStart` пишет параметр в `tg_bot_clients.source` как есть и перезаписывает при
// каждом /start; здесь — только подпись для менеджера (шапка темы, строка в leads).
// Формат: `<вид>[_<уточнение>]`.
//
//   car_<id>, sold_<id>, part_<номер>, website — сайт; машину и деталь шапка показывает
//   отдельной строкой, поэтому уточнение тут не выводим.
//   ig, tt, yt, th, tg — соцсети AXIS (воронка, решение владельца 03.12.2026); уточнение —
//   ролик или пост: `ig_morning` → «Instagram · morning».
//
// Пустой параметр — «написал боту сам». Незнакомый вид показываем как есть, а не прячем
// под «написал боту сам»: так новая метка видна менеджеру ещё до того, как её сюда добавят.
// Telegram пускает в параметр только A–Z, a–z, 0–9, «_» и «-», до 64 знаков.

const SITE: Record<string, string> = {
  car: "кнопка Telegram на машине",
  sold: "страница проданной машины",
  part: "страница запчасти",
  website: "плавающая кнопка сайта",
};

const SOCIAL: Record<string, string> = {
  ig: "Instagram",
  tt: "TikTok",
  yt: "YouTube",
  th: "Threads",
  tg: "группа Telegram",
};

export const DIRECT_SOURCE = "написал боту сам";

/** Подпись «откуда» для менеджера. Текст без HTML — экранирует вызывающий. */
export function sourceLabel(source: string | null | undefined): string {
  const raw = (source ?? "").trim();
  if (!raw) return DIRECT_SOURCE;
  const [head, ...rest] = raw.split("_");
  const kind = head.toLowerCase();
  if (SITE[kind]) return SITE[kind];
  if (SOCIAL[kind]) {
    const detail = rest.join("_");
    return detail ? `${SOCIAL[kind]} · ${detail}` : SOCIAL[kind];
  }
  return `ссылка с меткой «${raw}»`;
}
