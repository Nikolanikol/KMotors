// app/sitemap-google-parts.xml/route.ts — карточки запчастей ДЛЯ GOOGLE (из /sitemap.xml).
//
// Только адреса из списка спроса (src/data/google-demand.ts, parts.ru и parts.en), и
// только те, что сейчас отвечают 200 и открыты: строка есть, ключ — её канонический
// слаг, цена есть. Правила — src/lib/googleSitemap.ts, запросы — googleSitemapDb.ts.
// Полная карта запчастей для Bing — /sitemap-parts/[page].
import { NextResponse } from "next/server";
import { demandKeysByLang, googlePartUrls, uniqueDemandKeys } from "@/lib/googleSitemap";
import { loadDemandPartRows } from "@/lib/googleSitemapDb";
import { getPartContentDates } from "@/lib/partContent";
import {
  EMPTY_URLSET_XML,
  SITEMAP_UNAVAILABLE_INIT,
  buildUrlsetXml,
  sitemapCacheHeaders,
} from "@/lib/sitemapXml";

export const revalidate = 86400; // как sitemap-parts: раз в сутки

export async function GET() {
  try {
    const keys = demandKeysByLang("parts");
    const [rows, contentDates] = await Promise.all([
      loadDemandPartRows(uniqueDemandKeys(keys)),
      // Не бросает: сбой — пустая карта дат, lastmod остаётся по scraped_at.
      getPartContentDates(),
    ]);
    const xml = buildUrlsetXml(googlePartUrls(keys, rows, contentDates));
    return new NextResponse(xml, { headers: sitemapCacheHeaders(86400, 604800) });
  } catch (err) {
    console.error("[sitemap-google-parts]", err instanceof Error ? err.message : String(err));
    return new NextResponse(EMPTY_URLSET_XML, SITEMAP_UNAVAILABLE_INIT);
  }
}
