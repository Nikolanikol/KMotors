import { describe, expect, it } from "vitest";
import type { SitemapCar } from "@/lib/catalogSitemap";
import {
  demandKeysByLang,
  demandPartRow,
  googleCarUrls,
  googleFitmentUrls,
  googlePartUrls,
  parseFitmentKey,
  partLookups,
  uniqueDemandKeys,
  validDemandCarIds,
  type DemandKeys,
  type DemandPartRow,
  type DemandPartRows,
} from "@/lib/googleSitemap";
import { GOOGLE_SITEMAPS, sitemapIndexLocs } from "@/lib/sitemapIndex";
import { buildUrlsetXml } from "@/lib/sitemapXml";
import { SITE_URL } from "@/lib/site";
import { GOOGLE_DEMAND } from "@/data/google-demand";

const part = (id: number, part_number: string | null, price_krw: number | null, scraped_at: string | null = null): DemandPartRow => ({
  id,
  part_number,
  price_krw,
  scraped_at,
});

/** Как loadDemandPartRows: byId — по id, firstByPartNumber — первая по id строка артикула. */
function rowsOf(list: DemandPartRow[]): DemandPartRows {
  const sorted = [...list].sort((a, b) => a.id - b.id);
  const firstByPartNumber = new Map<string, DemandPartRow>();
  for (const r of sorted) {
    if (r.part_number && !firstByPartNumber.has(r.part_number)) firstByPartNumber.set(r.part_number, r);
  }
  return { byId: new Map(sorted.map((r) => [r.id, r])), firstByPartNumber };
}

describe("partLookups: что спрашивать у базы", () => {
  it("id-N — в id, остальное — артикулом (легаси «PN--название» — по артикулу)", () => {
    expect(partLookups(["id-25", "58101J5A55", "62800H1500--62800h1500", "id-25", "id-x"])).toEqual({
      ids: [25],
      partNumbers: ["58101J5A55", "62800H1500"],
    });
  });
});

describe("demandPartRow: в карту — только каноническая строка с ценой", () => {
  const rows = rowsOf([
    part(10, "AAA", 50_000, "2026-10-01T00:00:00Z"),
    part(11, "AAA", 0), // вторая строка того же артикула
    part(20, "BBB", 0), // без цены
    part(30, null, 70_000), // без артикула: канонический слаг id-30
    part(40, "CCC", 90_000),
  ]);

  it("артикул → строка с наименьшим id", () => {
    expect(demandPartRow("AAA", rows)?.id).toBe(10);
  });

  it("id-N у строки без артикула — сама строка", () => {
    expect(demandPartRow("id-30", rows)?.id).toBe(30);
  });

  it("id-N у строки с артикулом — нет: карточка уходит 301 на артикул", () => {
    expect(demandPartRow("id-40", rows)).toBeNull();
    expect(demandPartRow("id-11", rows)).toBeNull();
  });

  it("легаси-слаг «PN--название» — нет: тоже 301", () => {
    expect(demandPartRow("AAA--tormoznoy-disk", rows)).toBeNull();
  });

  it("без цены — нет: карточка закрыта noindex для всех", () => {
    expect(demandPartRow("BBB", rows)).toBeNull();
  });

  it("строки нет — нет", () => {
    expect(demandPartRow("ZZZ", rows)).toBeNull();
    expect(demandPartRow("id-999", rows)).toBeNull();
  });
});

describe("googlePartUrls", () => {
  const rows = rowsOf([
    part(10, "AAA", 50_000, "2026-10-01T00:00:00Z"),
    part(20, "B&B", 60_000),
    part(30, null, 70_000),
    part(40, "NOPRICE", null),
  ]);
  const keys: DemandKeys = {
    ru: ["AAA", "NOPRICE", "id-30", "MISSING"],
    en: ["B&B", "AAA"],
  };
  const urls = googlePartUrls(keys, rows, { AAA: "2026-11-15" });

  it("язык за языком, только прошедшие отбор, адрес — /<lang>/parts/<slug>", () => {
    expect(urls.map((u) => u.loc)).toEqual([
      `${SITE_URL}/ru/parts/AAA`,
      `${SITE_URL}/ru/parts/id-30`,
      `${SITE_URL}/en/parts/B%26B`,
      `${SITE_URL}/en/parts/AAA`,
    ]);
  });

  it("lastmod — поздняя из scraped_at и даты экспертного блока; нет дат — нет lastmod", () => {
    expect(urls[0].lastmod).toBe("2026-11-15");
    expect(urls[1].lastmod).toBeUndefined();
  });

  it("в XML сегмент закодирован и экранирован, lastmod без даты опущен", () => {
    const xml = buildUrlsetXml(urls);
    expect(xml).toContain(`<loc>${SITE_URL}/en/parts/B%26B</loc>`);
    expect(xml).not.toContain("xhtml:link");
    expect(xml.match(/<lastmod>/g)).toHaveLength(2); // AAA на ru и на en
  });
});

describe("машины", () => {
  const car = (encar_id: string, first_seen_at = "2026-11-01T10:00:00+00:00"): SitemapCar => ({
    encar_id,
    first_seen_at,
  });

  it("validDemandCarIds: только 6–10 цифр, без повторов между языками", () => {
    expect(validDemandCarIds({ ru: ["41234567", "abc", "123", "41234567"], en: ["41234567", "42000000"] })).toEqual([
      "41234567",
      "42000000",
    ]);
  });

  it("googleCarUrls: только живые, адрес карточки и lastmod = first_seen_at", () => {
    const live = new Map([
      ["41234567", car("41234567")],
      ["42000000", car("42000000", "2026-12-01T00:00:00Z")],
    ]);
    const urls = googleCarUrls({ ru: ["41234567", "49999999"], en: ["42000000", "41234567", "<bad>"] }, live);
    expect(urls).toEqual([
      { loc: `${SITE_URL}/ru/catalog/41234567`, lastmod: "2026-11-01" },
      { loc: `${SITE_URL}/en/catalog/42000000`, lastmod: "2026-12-01" },
      { loc: `${SITE_URL}/en/catalog/41234567`, lastmod: "2026-11-01" },
    ]);
  });
});

describe("поколения (fitment)", () => {
  it("parseFitmentKey: ровно два непустых сегмента", () => {
    expect(parseFitmentKey("hyundai/avante-ad")).toEqual({ brand: "hyundai", slug: "avante-ad" });
    expect(parseFitmentKey("hyundai")).toBeNull();
    expect(parseFitmentKey("hyundai/")).toBeNull();
    expect(parseFitmentKey("a/b/c")).toBeNull();
  });

  it("googleFitmentUrls: только индексируемые поколения, бренд тоже должен совпасть", () => {
    const urls = googleFitmentUrls(
      { ru: ["hyundai/veloster", "kia/veloster"], en: ["hyundai/kona", "hyundai/thin"] },
      new Set(["hyundai/veloster", "hyundai/kona"])
    );
    expect(urls.map((u) => u.loc)).toEqual([
      `${SITE_URL}/ru/fitment/hyundai/veloster`,
      `${SITE_URL}/en/fitment/hyundai/kona`,
    ]);
    expect(urls.every((u) => u.lastmod === undefined)).toBe(true);
  });
});

describe("ключи спроса", () => {
  it("demandKeysByLang берёт списки ru и en как есть", () => {
    const keys = demandKeysByLang("parts");
    expect(keys.ru).toBe(GOOGLE_DEMAND.parts.ru);
    expect(keys.en).toBe(GOOGLE_DEMAND.parts.en);
  });

  it("uniqueDemandKeys схлопывает ключ, который есть в обоих языках", () => {
    expect(uniqueDemandKeys({ ru: ["a", "b"], en: ["b", "c"] })).toEqual(["a", "b", "c"]);
  });
});

describe("индекс сайтмапов для Google", () => {
  it("ровно пять файлов, без счётчиков из базы", async () => {
    const expected = [
      `${SITE_URL}/sitemap-google-main.xml`,
      `${SITE_URL}/sitemap-blog.xml`,
      `${SITE_URL}/sitemap-google-fitment.xml`,
      `${SITE_URL}/sitemap-google-parts.xml`,
      `${SITE_URL}/sitemap-google-cars.xml`,
    ];
    expect(GOOGLE_SITEMAPS.map((p) => `${SITE_URL}${p}`)).toEqual(expected);
    // Ветка "google" в базу не ходит: индекс — постоянный список.
    expect(await sitemapIndexLocs("google")).toEqual(expected);
  });
});
