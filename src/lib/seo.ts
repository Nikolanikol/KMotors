import { LANGS } from "@/lib/lang";
import { SITE_URL } from "@/lib/site";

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
