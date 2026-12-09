// app/sitemap-full.xml/route.ts — ПОЛНЫЙ индекс сайтмапов для Bing.
// Отправлен только в Bing Webmaster; в robots.txt его нет намеренно.
// Почему два индекса — src/lib/sitemapIndex.ts.
import { NextResponse } from "next/server";
import { SITEMAP_INDEX_HEADERS, sitemapIndexLocs, sitemapIndexXml } from "@/lib/sitemapIndex";

export const revalidate = 3600;

export async function GET() {
  const xml = sitemapIndexXml(await sitemapIndexLocs("full"));
  return new NextResponse(xml, { headers: SITEMAP_INDEX_HEADERS });
}
