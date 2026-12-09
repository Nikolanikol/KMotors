// Общие кирпичи сайтмапов: экранирование, плоский <urlset>, правило lastmod карточки
// запчасти. Чистый модуль — без базы и сети, проверяется vitest'ом
// (tests/seo/sitemapXml.spec.ts).

/** Экранирование текста для XML: амперсанд, угловые скобки и кавычки в <loc>/<href> ломают весь файл. */
export function xmlEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Запись плоского сайтмапа: адрес и, если есть честная дата, lastmod (YYYY-MM-DD). */
export interface SitemapUrl {
  loc: string;
  lastmod?: string;
}

export const EMPTY_URLSET_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>`;

/**
 * Ответ при сбое базы: 503 с пустым <urlset> и Retry-After — никогда не файл с дырами.
 * Обрезанная карта с 200 для поисковика значит «этих URL больше нет».
 */
export const SITEMAP_UNAVAILABLE_INIT = {
  status: 503,
  headers: { "Content-Type": "application/xml", "Retry-After": "300" },
} as const;

/** Заголовки удачного ответа: CDN держит файл столько же, сколько ISR (revalidate). */
export function sitemapCacheHeaders(maxAgeSec: number, swrSec: number) {
  return {
    "Content-Type": "application/xml",
    "Cache-Control": `public, max-age=${maxAgeSec}, stale-while-revalidate=${swrSec}`,
  };
}

/**
 * Плоский <urlset>: только <loc> и <lastmod>, без xhtml:link — hreflang несёт сама
 * страница. Значения экранируются здесь, вызывающий передаёт сырой адрес (сегменты
 * пути уже через encodeURIComponent). Без даты тег lastmod не пишется: «сегодня»
 * вместо неизвестной даты — ложный сигнал. Повтор адреса схлопывается (страховка:
 * дубль <loc> в одном файле Bing помечает ошибкой).
 */
export function buildUrlsetXml(urls: readonly SitemapUrl[]): string {
  const seen = new Set<string>();
  const blocks: string[] = [];
  for (const url of urls) {
    if (!url.loc || seen.has(url.loc)) continue;
    seen.add(url.loc);
    const lastmodTag = url.lastmod ? `\n    <lastmod>${xmlEscape(url.lastmod)}</lastmod>` : "";
    blocks.push(`  <url>\n    <loc>${xmlEscape(url.loc)}</loc>${lastmodTag}\n  </url>`);
  }
  if (blocks.length === 0) return EMPTY_URLSET_XML;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${blocks.join("\n")}
</urlset>`;
}

/**
 * lastmod карточки запчасти: поздняя из двух дат — scraped_at строки и дата
 * экспертного блока (kmotors_part_content). Без блока Google не узнал бы, что
 * карточка изменилась: scraped_at у неё прежний. Нет ни одной даты — undefined.
 * Нечитаемый scraped_at считается отсутствующим (toISOString на нём бросает).
 */
export function partLastmod(
  scrapedAt: string | null | undefined,
  contentDate: string | undefined
): string | undefined {
  const scraped = scrapedAt ? new Date(scrapedAt) : null;
  const scrapedDate =
    scraped && !Number.isNaN(scraped.getTime()) ? scraped.toISOString().slice(0, 10) : undefined;
  // ISO-даты YYYY-MM-DD сравниваются как строки
  return contentDate && (!scrapedDate || contentDate > scrapedDate) ? contentDate : scrapedDate;
}
