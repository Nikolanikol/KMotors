import { describe, expect, it } from "vitest";
import { buildMainSitemapXml, categoryLangs } from "@/lib/mainSitemap";
import { SITE_URL } from "@/lib/site";

const urlBlocks = (xml: string) => xml.match(/  <url>[\s\S]*?<\/url>/g) ?? [];
const locOf = (block: string) => /<loc>([^<]+)<\/loc>/.exec(block)![1];
const links = (block: string) =>
  [...block.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]);
const isCategory = (block: string) => locOf(block).includes("/parts/category/");

const SLUGS = ["brakes", "engine"];

describe("buildMainSitemapXml: категории запчастей по аудитории", () => {
  const full = buildMainSitemapXml("full", SLUGS);
  const google = buildMainSitemapXml("google", SLUGS);

  it("full: категория на всех четырёх языках, hreflang — все языки + x-default = ru", () => {
    const cats = urlBlocks(full).filter(isCategory);
    expect(cats.map(locOf)).toEqual(
      SLUGS.flatMap((s) =>
        ["ru", "en", "ka", "ar"].map((l) => `${SITE_URL}/${l}/parts/category/${s}`)
      )
    );
    for (const b of cats) {
      const slug = /category\/([^<"]+)<\/loc>/.exec(b)![1];
      expect(links(b)).toEqual([
        ["ru", `${SITE_URL}/ru/parts/category/${slug}`],
        ["en", `${SITE_URL}/en/parts/category/${slug}`],
        ["ka", `${SITE_URL}/ka/parts/category/${slug}`],
        ["ar", `${SITE_URL}/ar/parts/category/${slug}`],
        ["x-default", `${SITE_URL}/ru/parts/category/${slug}`],
      ]);
    }
  });

  it("google: <loc> категорий только ru и en, hreflang — ru, en и x-default = ru", () => {
    const cats = urlBlocks(google).filter(isCategory);
    expect(cats.map(locOf)).toEqual(
      SLUGS.flatMap((s) => ["ru", "en"].map((l) => `${SITE_URL}/${l}/parts/category/${s}`))
    );
    for (const b of cats) {
      const slug = /category\/([^<"]+)<\/loc>/.exec(b)![1];
      expect(links(b)).toEqual([
        ["ru", `${SITE_URL}/ru/parts/category/${slug}`],
        ["en", `${SITE_URL}/en/parts/category/${slug}`],
        ["x-default", `${SITE_URL}/ru/parts/category/${slug}`],
      ]);
    }
    expect(google).not.toMatch(/\/(ka|ar)\/parts\/category\//);
  });

  it("всё, кроме категорий, у двух аудиторий совпадает побайтно", () => {
    const rest = (xml: string) => urlBlocks(xml).filter((b) => !isCategory(b));
    expect(rest(google)).toEqual(rest(full));
    expect(rest(full).length).toBeGreaterThan(0);
  });

  it("без категорий (сбой БД) два файла одинаковы", () => {
    expect(buildMainSitemapXml("google", [])).toBe(buildMainSitemapXml("full", []));
    expect(buildMainSitemapXml("full", [])).not.toContain("/parts/category/");
  });

  it("обёртка файла прежняя: urlset с пространством xhtml", () => {
    expect(full.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:xhtml="http://www.w3.org/1999/xhtml">\n')).toBe(true);
    expect(full.endsWith("\n</urlset>")).toBe(true);
  });

  it("lastmod в основном сайтмапе не пишется ни для одной аудитории", () => {
    expect(full).not.toContain("<lastmod>");
    expect(google).not.toContain("<lastmod>");
  });

  it("categoryLangs: google — ru и en, full — все языки", () => {
    expect([...categoryLangs("google")]).toEqual(["ru", "en"]);
    expect([...categoryLangs("full")]).toEqual(["ru", "en", "ka", "ar"]);
  });
});
