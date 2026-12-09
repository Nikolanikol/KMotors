// app/sitemap-blog.xml/route.ts
import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase";
import { SITE_URL } from "@/lib/site";
import { makeAlternates } from "@/lib/seo";
import { blogIndexableLangs } from "@/lib/blogLangs";

export const revalidate = 3600;

const EMPTY_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>`;

export async function GET() {
  try {
    const supabase = createServerClient();
    const { data: posts } = await supabase
      .from("blog_posts")
      .select("slug, published_at, title_ru, title_en, content_ru, content_en")
      .eq("published", true)
      .order("published_at", { ascending: false });

    if (!posts || posts.length === 0) {
      return new NextResponse(EMPTY_XML, {
        headers: { "Content-Type": "application/xml" },
      });
    }

    const urlBlocks: string[] = [];

    // Языки статьи — по тому же правилу, что на странице (src/lib/blogLangs.ts):
    // только ru/en и только со своим текстом. Версия без перевода отдаёт noindex,
    // в карту её не кладём; hreflang — те же языки, что у страницы.
    for (const post of posts) {
      const langs = blogIndexableLangs(post);
      if (langs.length === 0) continue;
      const { languages } = makeAlternates(langs[0], `/blog/${post.slug}`, { langs });
      const alts = Object.entries(languages)
        .map(([l, href]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${href}"/>`)
        .join("\n");
      // Без даты публикации lastmod не пишем: «сейчас» в lastmod — ложный сигнал.
      const lastmod = post.published_at ? `\n    <lastmod>${post.published_at}</lastmod>` : "";
      for (const lang of langs) {
        urlBlocks.push(`  <url>
    <loc>${SITE_URL}/${lang}/blog/${post.slug}</loc>${lastmod}
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
${alts}
  </url>`);
      }
    }

    // Теги не включаем — они noindex

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlBlocks.join("\n")}
</urlset>`;

    return new NextResponse(xml, {
      headers: {
        "Content-Type": "application/xml",
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    });
  } catch {
    return new NextResponse(EMPTY_XML, {
      headers: { "Content-Type": "application/xml" },
    });
  }
}
