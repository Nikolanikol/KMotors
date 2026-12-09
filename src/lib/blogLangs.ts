/**
 * На каких языках статья блога индексируется — одно правило для страницы статьи
 * (robots, canonical, hreflang) и для sitemap-blog.xml.
 *
 * Индексируем только ru и en, и только если у статьи есть СВОЙ текст на этом
 * языке. Без перевода страница показывает фолбэк (язык → en → ru), то есть чужой
 * текст под чужим `lang` — на 09.12.2026 так 12 из 39 адресов /en/blog/* отдавали
 * русскую статью с hreflang="en" и лежали в сайтмапе дублями /ru-версий.
 */

export const BLOG_INDEXABLE_LANGS = ["ru", "en"] as const;

type BlogRow = Record<string, unknown>;

function hasText(v: unknown): boolean {
  return typeof v === "string" && v.trim().length > 0;
}

/** Языки из BLOG_INDEXABLE_LANGS, на которых у статьи есть свои заголовок и текст. */
export function blogIndexableLangs(row: BlogRow): string[] {
  return BLOG_INDEXABLE_LANGS.filter(
    (l) => hasText(row[`title_${l}`]) && hasText(row[`content_${l}`])
  );
}

/**
 * Язык, чей текст реально показан на странице `lang` (тот же фолбэк, что при
 * чтении поста: язык → en → ru). Сюда указывает canonical неиндексируемой версии.
 */
export function blogShownLang(row: BlogRow, lang: string): string {
  if (hasText(row[`content_${lang}`])) return lang;
  if (hasText(row.content_en)) return "en";
  return "ru";
}
