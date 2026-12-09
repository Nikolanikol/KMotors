// Какие страницы открыты для Google. Список — src/data/google-demand.ts, почему
// так — его шапка. Здесь только поиск по списку и правило robots.
//
// Правило одно для всех трёх видов карточек: адрес есть в списке спроса своего
// языка — robots не трогаем (индекс разрешён всем); нет — GOOGLE_ONLY_NOINDEX
// (закрыто только для Google, Bing и ChatGPT видят). Собственные причины
// закрыть страницу для всех (нет цены, продана, тонкая) проверяются раньше и
// главнее этого правила.

import type { Metadata } from "next";
import { GOOGLE_DEMAND } from "@/data/google-demand";
import { GOOGLE_ONLY_NOINDEX } from "@/lib/seo";

export type GoogleDemandKind = keyof typeof GOOGLE_DEMAND;

/** Языки, на которых у Google вообще бывает спрос. Остальные закрыты целиком. */
export const GOOGLE_DEMAND_LANGS = ["ru", "en"] as const;
export type GoogleDemandLang = (typeof GOOGLE_DEMAND_LANGS)[number];

/**
 * Язык открыт для Google. Для страниц вне списка спроса (категории запчастей)
 * это и есть всё правило: ka/ar переведены частично и для Google закрыты.
 */
export function isGoogleOpenLang(lang: string): lang is GoogleDemandLang {
  return (GOOGLE_DEMAND_LANGS as readonly string[]).includes(lang);
}

const isDemandLang = isGoogleOpenLang;

const sets = new Map<string, Set<string>>();

function demandSet(kind: GoogleDemandKind, lang: GoogleDemandLang): Set<string> {
  const id = `${kind}:${lang}`;
  let set = sets.get(id);
  if (!set) {
    set = new Set<string>(GOOGLE_DEMAND[kind][lang]);
    sets.set(id, set);
  }
  return set;
}

/** Есть ли у адреса спрос в Google на этом языке. */
export function isGoogleDemand(kind: GoogleDemandKind, lang: string, key: string): boolean {
  return isDemandLang(lang) && demandSet(kind, lang).has(key);
}

/** Ключи спроса одного языка — для сайтмапа Google. */
export function googleDemandKeys(kind: GoogleDemandKind, lang: GoogleDemandLang): readonly string[] {
  return GOOGLE_DEMAND[kind][lang];
}

/**
 * robots для открытой (индексируемой) страницы: undefined — спрос есть, ничего не
 * выставляем; иначе — закрыть только для Google.
 */
export function googleDemandRobots(
  kind: GoogleDemandKind,
  lang: string,
  key: string
): Metadata["robots"] | undefined {
  return isGoogleDemand(kind, lang, key) ? undefined : GOOGLE_ONLY_NOINDEX;
}
