// app/sitemap-google-fitment.xml/route.ts — страницы поколений ДЛЯ GOOGLE (из /sitemap.xml).
//
// Только ключи из списка спроса (src/data/google-demand.ts, fitment.ru и fitment.en), и
// только поколения, чьи страницы индексируемы (parts_count ≥ FITMENT_MIN_PARTS).
// Правила — src/lib/googleSitemap.ts, запросы — googleSitemapDb.ts.
// Полная карта поколений для Bing — /sitemap-fitment.xml.
import { NextResponse } from "next/server";
import { demandKeysByLang, googleFitmentUrls, uniqueDemandKeys } from "@/lib/googleSitemap";
import { loadIndexableFitmentKeys } from "@/lib/googleSitemapDb";
import {
  EMPTY_URLSET_XML,
  SITEMAP_UNAVAILABLE_INIT,
  buildUrlsetXml,
  sitemapCacheHeaders,
} from "@/lib/sitemapXml";

export const revalidate = 86400; // как sitemap-fitment

export async function GET() {
  try {
    const keys = demandKeysByLang("fitment");
    const indexable = await loadIndexableFitmentKeys(uniqueDemandKeys(keys));
    const xml = buildUrlsetXml(googleFitmentUrls(keys, indexable));
    return new NextResponse(xml, { headers: sitemapCacheHeaders(86400, 604800) });
  } catch (err) {
    console.error("[sitemap-google-fitment]", err instanceof Error ? err.message : String(err));
    return new NextResponse(EMPTY_URLSET_XML, SITEMAP_UNAVAILABLE_INIT);
  }
}
