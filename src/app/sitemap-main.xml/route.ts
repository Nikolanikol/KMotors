// app/sitemap-main.xml/route.ts — основной сайтмап, ПОЛНЫЙ (для Bing, из /sitemap-full.xml).
// Вариант для Google — /sitemap-google-main.xml. Сборка — src/lib/mainSitemap.ts.
import { NextResponse } from "next/server";
import { MAIN_SITEMAP_HEADERS, getMainSitemapXml } from "@/lib/mainSitemapDb";

export async function GET() {
  return new NextResponse(await getMainSitemapXml("full"), { headers: MAIN_SITEMAP_HEADERS });
}
