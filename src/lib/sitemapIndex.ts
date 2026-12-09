// Индексы сайтмапов: один для Google, один полный — для Bing.
//
// Зачем два (решение владельца 09.12.2026, docs/seo-indexing/log.md): Google
// 27.09.2026 понизил сайт целиком (September 2026 spam update), Bing — нет, и
// поиск ChatGPT, живой канал заявок, стоит на индексе Bing. Google получает
// урезанный набор, Bing — всё.
//
// - /sitemap.xml      — для Google: указан в robots.txt и в Search Console.
//                       Без каталога машин (карточки машин для Google закрыты).
// - /sitemap-full.xml — для Bing: отправлен только в Bing Webmaster, в robots.txt
//                       его нет. Bing читает и robots.txt, и этот файл — вместе
//                       выходит полный набор.
import { createServerClient } from "@/lib/supabase";
import {
  CATALOG_SITEMAP_PAGE_SIZE,
  CATALOG_SITEMAP_MAX,
  sitemapFileCount,
} from "@/lib/catalogSitemap";
import { countSitemapCars } from "@/lib/catalogSitemapDb";
import { SITE_URL } from "@/lib/site";

export type SitemapAudience = "google" | "full";

// Размер файла и потолок каталога живут в src/lib/catalogSitemap.ts — оттуда же
// их берёт sitemap-catalog/[page].
const PARTS_PAGE_SIZE = 1_000;

async function fetchPartsCount(): Promise<number> {
  try {
    const supabase = createServerClient();
    const { count } = await supabase
      .from("parts_products")
      .select("*", { count: "exact", head: true });
    return count ?? 0;
  } catch {
    return 49_000; // фолбэк
  }
}

async function catalogPageCount(): Promise<number> {
  // Число файлов каталога — по РЕАЛЬНОМУ содержимому cars_seen, а не по потолку.
  // Supabase не ответил (null) — тогда потолок: индекс без каталога значит
  // «этих URL у нас больше нет».
  const catalogCount = await countSitemapCars();
  return catalogCount === null
    ? CATALOG_SITEMAP_MAX / CATALOG_SITEMAP_PAGE_SIZE
    : sitemapFileCount(catalogCount);
}

/** Адреса дочерних сайтмапов для своей аудитории. */
export async function sitemapIndexLocs(audience: SitemapAudience): Promise<string[]> {
  const withCatalog = audience === "full";
  const [partsCount, catalogPages] = await Promise.all([
    fetchPartsCount(),
    withCatalog ? catalogPageCount() : Promise.resolve(0),
  ]);
  const partsPages = Math.ceil(partsCount / PARTS_PAGE_SIZE) || 49;

  return [
    `${SITE_URL}/sitemap-main.xml`,
    `${SITE_URL}/sitemap-blog.xml`,
    `${SITE_URL}/sitemap-fitment.xml`,
    ...Array.from({ length: partsPages }, (_, i) => `${SITE_URL}/sitemap-parts/${i + 1}`),
    ...Array.from({ length: catalogPages }, (_, i) => `${SITE_URL}/sitemap-catalog/${i + 1}`),
  ];
}

export function sitemapIndexXml(locs: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${locs.map((loc) => `  <sitemap><loc>${loc}</loc></sitemap>`).join("\n")}
</sitemapindex>`;
}

export const SITEMAP_INDEX_HEADERS = {
  "Content-Type": "application/xml",
  "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
} as const;
