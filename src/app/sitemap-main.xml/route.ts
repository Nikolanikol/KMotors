// app/sitemap-main.xml/route.ts
import { NextResponse } from "next/server";
import { MODEL_PAGES, MODEL_PAGE_LANGS } from "@/data/model-pages";
import { getIndexableCategorySlugs } from "@/lib/partsCategories";
import { COUNTRIES, DEFAULT_COUNTRY } from "@/lib/customs/core/registry";
import { hasCustomsDictionary } from "@/lib/customs/serverDict";
import { isTrackingIndexed } from "@/lib/emsTracking";
import { SITE_URL } from "@/lib/site";
import { LANGS } from "@/lib/lang";

interface PageConfig {
  path: string; // e.g. "" for home, "catalog", "blog", etc.
  priority: number;
  changefreq: string;
  /**
   * Языки, на которых страница индексируема. По умолчанию все.
   *
   * Нужен там, где страница существует не на всех языках сразу: подавать в
   * сайтмапе URL, который сам отдаёт noindex, — прямой конфликт сигналов.
   */
  langFilter?: (lang: string) => boolean;
}

const PAGES: PageConfig[] = [
  { path: "",        priority: 1.0, changefreq: "weekly"  },
  { path: "catalog", priority: 0.9, changefreq: "weekly"  },
  // Хаб блога индексируется только на ru: остальные языки отдают noindex и
  // canonical на /ru/blog (blog/page.tsx) — в сайтмапе им не место.
  { path: "blog",    priority: 0.8, changefreq: "daily", langFilter: (lang) => lang === "ru" },
  { path: "parts",   priority: 0.8, changefreq: "weekly"  },
  // Хаб калькулятора живёт по тому же правилу, что и страницы стран ниже:
  // без словаря страница отдаётся с noindex, значит и в сайтмапе её нет.
  { path: "calculator", priority: 0.85, changefreq: "monthly", langFilter: hasCustomsDictionary },
  { path: "buy",     priority: 0.7, changefreq: "monthly" },
  { path: "contact", priority: 0.6, changefreq: "monthly" },
  // Отслеживание: словаря на ka/ar нет, страница там показывает английский и
  // отдаётся с noindex — те же ворота, что в generateMetadata.
  { path: "tracking", priority: 0.6, changefreq: "monthly", langFilter: isTrackingIndexed },
];

function buildUrl(lang: string, path: string) {
  // Без хвостового слэша: trailingSlash=false, /ru/ отдаёт 308 → /ru
  return path ? `${SITE_URL}/${lang}/${path}` : `${SITE_URL}/${lang}`;
}

function alternates(path: string, langs: readonly string[] = LANGS) {
  const links = langs.map(
    (lang) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${buildUrl(lang, path)}"/>`
  );
  // x-default points to Russian — но только если русская версия в кластере есть
  if (langs.includes("ru")) {
    links.push(
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${buildUrl("ru", path)}"/>`
    );
  }
  return links.join("\n");
}

export async function GET() {
  // lastmod здесь не пишем: настоящей даты изменения у этих страниц нет, а «время
  // запроса» (было до 09.12.2026) поисковики распознают как ложный сигнал и
  // перестают доверять lastmod всего сайтмапа.

  // Generate one <url> block per page × language
  const urlBlocks: string[] = [];

  for (const page of PAGES) {
    const langs = page.langFilter ? LANGS.filter(page.langFilter) : LANGS;
    for (const lang of langs) {
      const loc = buildUrl(lang, page.path);
      urlBlocks.push(
        `  <url>\n    <loc>${loc}</loc>\n    <changefreq>${page.changefreq}</changefreq>\n    <priority>${page.priority}</priority>\n${alternates(page.path, langs)}\n  </url>`
      );
    }
  }

  // Калькуляторы растаможки по странам.
  //
  // Языки фильтруются по наличию словаря: без перевода страница отдаётся с
  // noindex, а подавать в сайтмапе то, что закрыто от индексации, — прямой
  // конфликт сигналов. Список расширится сам, когда переводы появятся.
  const customsLangs = LANGS.filter(hasCustomsDictionary);
  for (const country of COUNTRIES) {
    // Страна по умолчанию живёт на /calculator, который уже есть в PAGES;
    // её сегмент 301-редиректится туда же и в сайтмапе не нужен.
    if (country.id === DEFAULT_COUNTRY) continue;
    const countryPath = `calculator/${country.id}`;
    for (const lang of customsLangs) {
      const loc = buildUrl(lang, countryPath);
      urlBlocks.push(
        `  <url>\n    <loc>${loc}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n${alternates(countryPath, customsLangs)}\n  </url>`
      );
    }
  }

  // Model pages
  for (const model of MODEL_PAGES) {
    const modelPath = `models/${model.slug}`;
    // Только языки со своим текстом: ka/ar отдают noindex (models/[slug]/page.tsx).
    for (const lang of MODEL_PAGE_LANGS) {
      const loc = buildUrl(lang, modelPath);
      urlBlocks.push(
        `  <url>\n    <loc>${loc}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n${alternates(modelPath, MODEL_PAGE_LANGS)}\n  </url>`
      );
    }
  }

  // Категории запчастей. Только те, что проходят порог по числу товаров —
  // остальные отдают noindex, и класть их сюда было бы противоречиво.
  // Список никогда не роняет сайтмап: при сбое БД он просто пустой.
  let categorySlugs: string[] = [];
  try {
    categorySlugs = await getIndexableCategorySlugs();
  } catch {
    categorySlugs = [];
  }
  for (const slug of categorySlugs) {
    const catPath = `parts/category/${slug}`;
    for (const lang of LANGS) {
      const loc = buildUrl(lang, catPath);
      urlBlocks.push(
        `  <url>\n    <loc>${loc}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n${alternates(catPath)}\n  </url>`
      );
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlBlocks.join("\n")}
</urlset>`;

  return new NextResponse(xml, { headers: { "Content-Type": "application/xml" } });
}
