// app/sitemap.xml/route.ts — индекс сайтмапов ДЛЯ GOOGLE (урезанный).
// Полный индекс для Bing — /sitemap-full.xml. Почему два — src/lib/sitemapIndex.ts.
import { NextResponse } from "next/server";
import { SITEMAP_INDEX_HEADERS, sitemapIndexLocs, sitemapIndexXml } from "@/lib/sitemapIndex";

export const revalidate = 3600;

export async function GET() {
  const xml = sitemapIndexXml(await sitemapIndexLocs("google"));
  return new NextResponse(xml, { headers: SITEMAP_INDEX_HEADERS });
}
