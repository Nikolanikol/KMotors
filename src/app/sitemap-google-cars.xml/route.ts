// app/sitemap-google-cars.xml/route.ts — карточки машин ДЛЯ GOOGLE (из /sitemap.xml).
//
// Только id из списка спроса (src/data/google-demand.ts, cars.ru и cars.en), и только
// живые — по тому же правилу, что сайтмап каталога (resolveSitemapScope в
// catalogSitemapDb.ts). Правила — src/lib/googleSitemap.ts, запросы — googleSitemapDb.ts.
// Полный каталог для Bing — /sitemap-catalog/[page].
import { NextResponse } from "next/server";
import { demandKeysByLang, googleCarUrls, validDemandCarIds } from "@/lib/googleSitemap";
import { loadLiveDemandCars } from "@/lib/googleSitemapDb";
import {
  EMPTY_URLSET_XML,
  SITEMAP_UNAVAILABLE_INIT,
  buildUrlsetXml,
  sitemapCacheHeaders,
} from "@/lib/sitemapXml";

export const revalidate = 3600; // как sitemap-catalog: машины продаются быстро

export async function GET() {
  try {
    const keys = demandKeysByLang("cars");
    const live = await loadLiveDemandCars(validDemandCarIds(keys));
    const xml = buildUrlsetXml(googleCarUrls(keys, live));
    return new NextResponse(xml, { headers: sitemapCacheHeaders(3600, 86400) });
  } catch (err) {
    console.error("[sitemap-google-cars]", err instanceof Error ? err.message : String(err));
    return new NextResponse(EMPTY_URLSET_XML, SITEMAP_UNAVAILABLE_INIT);
  }
}
