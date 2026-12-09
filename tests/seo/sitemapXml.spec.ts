import { describe, expect, it } from "vitest";
import {
  EMPTY_URLSET_XML,
  SITEMAP_UNAVAILABLE_INIT,
  buildUrlsetXml,
  partLastmod,
  xmlEscape,
} from "@/lib/sitemapXml";

const urlBlocks = (xml: string) => xml.match(/<url>[\s\S]*?<\/url>/g) ?? [];

describe("xmlEscape", () => {
  it("экранирует все пять спецсимволов XML", () => {
    expect(xmlEscape(`a&b<c>d"e'f`)).toBe("a&amp;b&lt;c&gt;d&quot;e&apos;f");
  });

  it("амперсанд экранируется первым: готовая сущность не схлопывается", () => {
    expect(xmlEscape("&amp;")).toBe("&amp;amp;");
  });
});

describe("buildUrlsetXml: плоский <urlset>", () => {
  it("экранирует <loc> и <lastmod>: & и ' в адресе не ломают файл", () => {
    const xml = buildUrlsetXml([{ loc: "https://x.test/ru/parts/A&B'C", lastmod: "2026-12-01" }]);
    expect(xml).toContain("<loc>https://x.test/ru/parts/A&amp;B&apos;C</loc>");
    expect(xml).not.toMatch(/<loc>[^<]*&(?!amp;|apos;|lt;|gt;|quot;)/);
  });

  it("без даты тега <lastmod> нет вовсе, с датой — есть", () => {
    const xml = buildUrlsetXml([
      { loc: "https://x.test/a" },
      { loc: "https://x.test/b", lastmod: "2026-11-30" },
      { loc: "https://x.test/c", lastmod: "" },
    ]);
    const [a, b, c] = urlBlocks(xml);
    expect(a).not.toContain("<lastmod>");
    expect(b).toContain("<lastmod>2026-11-30</lastmod>");
    expect(c).not.toContain("<lastmod>");
  });

  it("точная форма записи: только loc и lastmod, без xhtml:link, priority и changefreq", () => {
    expect(buildUrlsetXml([{ loc: "https://x.test/a", lastmod: "2026-01-02" }])).toBe(
      `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://x.test/a</loc>
    <lastmod>2026-01-02</lastmod>
  </url>
</urlset>`
    );
  });

  it("повтор адреса схлопывается, порядок сохраняется", () => {
    const xml = buildUrlsetXml([
      { loc: "https://x.test/b" },
      { loc: "https://x.test/a" },
      { loc: "https://x.test/b", lastmod: "2026-01-01" },
    ]);
    expect([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])).toEqual([
      "https://x.test/b",
      "https://x.test/a",
    ]);
  });

  it("пустой список — пустой валидный <urlset>", () => {
    expect(buildUrlsetXml([])).toBe(EMPTY_URLSET_XML);
    expect(EMPTY_URLSET_XML).toMatch(/<urlset[^>]*><\/urlset>$/);
  });
});

describe("partLastmod: правило sitemap-parts", () => {
  it("берёт позднюю из scraped_at и даты экспертного блока", () => {
    expect(partLastmod("2026-10-01T12:00:00Z", "2026-11-05")).toBe("2026-11-05");
    expect(partLastmod("2026-11-20T12:00:00Z", "2026-11-05")).toBe("2026-11-20");
  });

  it("одна дата из двух — она и идёт; ни одной — undefined", () => {
    expect(partLastmod(null, "2026-11-05")).toBe("2026-11-05");
    expect(partLastmod("2026-10-01T12:00:00Z", undefined)).toBe("2026-10-01");
    expect(partLastmod(null, undefined)).toBeUndefined();
    expect(partLastmod("", undefined)).toBeUndefined();
  });

  it("нечитаемый scraped_at не бросает и считается отсутствующим", () => {
    expect(partLastmod("not a date", undefined)).toBeUndefined();
    expect(partLastmod("not a date", "2026-11-05")).toBe("2026-11-05");
  });
});

describe("SITEMAP_UNAVAILABLE_INIT", () => {
  it("503 с Retry-After: сбой базы не выдаётся за пустую карту", () => {
    expect(SITEMAP_UNAVAILABLE_INIT.status).toBe(503);
    expect(SITEMAP_UNAVAILABLE_INIT.headers["Retry-After"]).toBeTruthy();
  });
});
