// Основной сайтмап: запрос к базе (индексируемые категории запчастей) + сборка.
// Чистая часть — mainSitemap.ts. Отдают /sitemap-main.xml ("full", Bing) и
// /sitemap-google-main.xml ("google").
import { buildMainSitemapXml } from "@/lib/mainSitemap";
import { getIndexableCategorySlugs } from "@/lib/partsCategories";
import type { SitemapAudience } from "@/lib/sitemapIndex";

export const MAIN_SITEMAP_HEADERS = { "Content-Type": "application/xml" } as const;

export async function getMainSitemapXml(audience: SitemapAudience): Promise<string> {
  // Список категорий никогда не роняет сайтмап: при сбое БД он просто пустой.
  let categorySlugs: string[] = [];
  try {
    categorySlugs = await getIndexableCategorySlugs();
  } catch {
    categorySlugs = [];
  }
  return buildMainSitemapXml(audience, categorySlugs);
}
