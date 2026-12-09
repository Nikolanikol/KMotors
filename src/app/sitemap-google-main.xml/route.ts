// app/sitemap-google-main.xml/route.ts — основной сайтмап ДЛЯ GOOGLE (из /sitemap.xml).
// От /sitemap-main.xml отличается только категориями запчастей: ru и en, без ka/ar.
// Почему — шапки src/lib/mainSitemap.ts и src/lib/sitemapIndex.ts.
import { NextResponse } from "next/server";
import { MAIN_SITEMAP_HEADERS, getMainSitemapXml } from "@/lib/mainSitemapDb";

export async function GET() {
  return new NextResponse(await getMainSitemapXml("google"), { headers: MAIN_SITEMAP_HEADERS });
}
