import { describe, expect, it } from "vitest";
import { GOOGLE_DEMAND } from "@/data/google-demand";
import {
  GOOGLE_DEMAND_LANGS,
  googleDemandKeys,
  googleDemandRobots,
  isGoogleDemand,
} from "@/lib/googleDemand";
import { GOOGLE_ONLY_NOINDEX } from "@/lib/seo";

// Ключи берутся из самого списка, а не зашиваются: список обновляется раз в неделю,
// и тест не должен ломаться от того, что конкретный артикул выпал из спроса.
const kinds = ["parts", "cars", "fitment"] as const;

function ruOnlyKey(kind: (typeof kinds)[number]): string | undefined {
  const en = new Set<string>(GOOGLE_DEMAND[kind].en);
  return GOOGLE_DEMAND[kind].ru.find((k) => !en.has(k));
}

describe("googleDemand: открыто для Google только то, что в списке своего языка", () => {
  it("языки спроса — ровно ru и en", () => {
    expect([...GOOGLE_DEMAND_LANGS]).toEqual(["ru", "en"]);
  });

  it("ключ из ru-списка открыт на ru: robots не выставляется", () => {
    for (const kind of kinds) {
      const key = GOOGLE_DEMAND[kind].ru[0];
      expect(key, `${kind}: ru-список пуст`).toBeTruthy();
      expect(isGoogleDemand(kind, "ru", key)).toBe(true);
      expect(googleDemandRobots(kind, "ru", key)).toBeUndefined();
    }
  });

  it("тот же ключ на en закрыт для Google, если в en-списке его нет", () => {
    const key = ruOnlyKey("parts");
    expect(key, "в parts.ru нет ключа, которого нет в parts.en").toBeTruthy();
    expect(isGoogleDemand("parts", "en", key!)).toBe(false);
    expect(googleDemandRobots("parts", "en", key!)).toEqual(GOOGLE_ONLY_NOINDEX);
  });

  it("на ka и ar любой ключ — GOOGLE_ONLY_NOINDEX, даже если он в обоих списках", () => {
    for (const kind of kinds) {
      const keys = [...GOOGLE_DEMAND[kind].ru, ...GOOGLE_DEMAND[kind].en, "no-such-key"];
      for (const lang of ["ka", "ar"]) {
        for (const key of keys) {
          expect(isGoogleDemand(kind, lang, key)).toBe(false);
          expect(googleDemandRobots(kind, lang, key)).toEqual(GOOGLE_ONLY_NOINDEX);
        }
      }
    }
  });

  it("неизвестный язык (в т.ч. отключённый ko) закрыт так же", () => {
    expect(googleDemandRobots("parts", "ko", GOOGLE_DEMAND.parts.ru[0])).toEqual(GOOGLE_ONLY_NOINDEX);
  });

  it("GOOGLE_ONLY_NOINDEX закрывает только googlebot, а не всех роботов", () => {
    expect(GOOGLE_ONLY_NOINDEX).toMatchObject({ googleBot: { index: false } });
    expect((GOOGLE_ONLY_NOINDEX as { index?: boolean }).index).not.toBe(false);
  });

  it("googleDemandKeys отдаёт список своего языка как есть", () => {
    expect(googleDemandKeys("cars", "en")).toBe(GOOGLE_DEMAND.cars.en);
    expect(googleDemandKeys("fitment", "ru")).toBe(GOOGLE_DEMAND.fitment.ru);
  });
});
