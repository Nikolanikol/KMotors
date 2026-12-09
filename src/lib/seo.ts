import { LANGS } from "@/lib/lang";
import type { Metadata } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * Закрыть страницу ТОЛЬКО для Google: `<meta name="googlebot" content="noindex, follow">`.
 * Bing читает `robots` и `bingbot`, этот тег для него не существует, поэтому для
 * Bing и поиска ChatGPT (стоит на Bing) страница остаётся открытой. HTML один для
 * всех — не клоакинг; тег нельзя подставлять по User-Agent.
 *
 * Зачем (решение владельца 09.12.2026, docs/seo-indexing/log.md): 27.09.2026 Google
 * понизил сайт целиком (September 2026 spam update); официальная мера против
 * scaled content abuse — «exclude it from Search». Bing сайт не понижал.
 *
 * Кому открыт Google — src/lib/googleDemand.ts (карточки и подборы со спросом,
 * категории только ru/en).
 */
export const GOOGLE_ONLY_NOINDEX: Metadata["robots"] = {
  googleBot: { index: false, follow: true },
};

export interface AlternatesOptions {
  /**
   * Язык, на который указывает hreflang="x-default". По умолчанию `ru` — как у
   * всего сайта. Карточка авто передаёт `en` (решение владельца 27.11.2026:
   * упор на английские адреса); карта сайта выводит тот же адрес.
   */
  xDefault?: "en" | "ru";
  /**
   * Языки, у которых страница РЕАЛЬНО есть и индексируется. По умолчанию все
   * `LANGS`. Нужен там, где часть языков отдаёт noindex или чужой текст (статья
   * блога без перевода): hreflang на такую версию — конфликт сигналов, Google и
   * Bing видят дубль. x-default берётся из этого списка: если `xDefault` в нём
   * нет, указывает на первый язык списка.
   */
  langs?: readonly string[];
}

export function makeAlternates(lang: string, path: string, opts?: AlternatesOptions) {
  const langs = opts?.langs?.length ? opts.langs : LANGS;
  const languages: Record<string, string> = {};
  for (const l of langs) {
    languages[l] = `${SITE_URL}/${l}${path}`;
  }
  const wantedDefault = opts?.xDefault ?? "ru";
  const xDefault = langs.includes(wantedDefault) ? wantedDefault : langs[0];
  languages["x-default"] = `${SITE_URL}/${xDefault}${path}`;
  return {
    canonical: `${SITE_URL}/${lang}${path}`,
    languages,
  };
}
