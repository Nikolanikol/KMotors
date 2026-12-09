// Сайтмапы ДЛЯ GOOGLE по списку спроса (src/data/google-demand.ts): какие ключи
// спроса попадают в карту и с какими адресами. Чистая часть — без базы: строки из
// Supabase приносит googleSitemapDb.ts, здесь только правила отбора, поэтому они
// проверяются vitest'ом (tests/seo/googleSitemap.spec.ts).
//
// Правило для всех трёх видов: адрес идёт в карту, только если страница по нему
// сейчас открыта для индекса и отвечает 200 без редиректа. Ключ спроса взят из GSC
// и мог устареть (товар без цены, машина продана, поколение похудело) — такой адрес
// в карте был бы конфликтом сигналов. hreflang в эти файлы не кладём: его несёт
// сама страница, а на ka/ar карточки для Google закрыты.
import { ENCAR_ID_RE, carLastmod, carUrl, type SitemapCar } from "@/lib/catalogSitemap";
import {
  GOOGLE_DEMAND_LANGS,
  googleDemandKeys,
  type GoogleDemandKind,
  type GoogleDemandLang,
} from "@/lib/googleDemand";
import { hasPrice } from "@/lib/partsSeo";
import { SITE_URL } from "@/lib/site";
import { partLastmod, type SitemapUrl } from "@/lib/sitemapXml";
import { generatePartSlug, parsePartSlug } from "@/utils/partSlug";

/** Ключи спроса по языкам. */
export type DemandKeys = Record<GoogleDemandLang, readonly string[]>;

/** Ключи спроса одного вида на всех языках спроса (ru, en). */
export function demandKeysByLang(kind: GoogleDemandKind): DemandKeys {
  const out = {} as Record<GoogleDemandLang, readonly string[]>;
  for (const lang of GOOGLE_DEMAND_LANGS) out[lang] = googleDemandKeys(kind, lang);
  return out;
}

/** Все ключи всех языков без повторов — что спрашивать у базы. */
export function uniqueDemandKeys(keys: DemandKeys): string[] {
  return [...new Set(GOOGLE_DEMAND_LANGS.flatMap((lang) => keys[lang]))];
}

// ─── Запчасти ────────────────────────────────────────────────────────────────

/** Строка parts_products — ровно те поля, что нужны отбору и lastmod. */
export interface DemandPartRow {
  id: number;
  part_number: string | null;
  price_krw: number | null;
  scraped_at: string | null;
}

/** Строки, найденные под ключи: по id (ключи "id-N") и первая по id строка артикула. */
export interface DemandPartRows {
  byId: ReadonlyMap<number, DemandPartRow>;
  /** Артикул → строка с наименьшим id: её показывает карточка, она же каноническая. */
  firstByPartNumber: ReadonlyMap<string, DemandPartRow>;
}

/** Что искать в базе: id из ключей "id-N" и артикулы из остальных. */
export function partLookups(keys: Iterable<string>): { ids: number[]; partNumbers: string[] } {
  const ids = new Set<number>();
  const partNumbers = new Set<string>();
  for (const key of keys) {
    const { partNumber, productId } = parsePartSlug(key);
    if (productId !== null) ids.add(productId);
    else if (partNumber) partNumbers.add(partNumber);
  }
  return { ids: [...ids], partNumbers: [...partNumbers] };
}

/**
 * Строка, которую карточка /parts/<key> покажет с ответом 200, если ключ годится в
 * карту Google; иначе null. Повторяет fetchProduct из parts/[slug]/page.tsx:
 * - "id-N" → строка N; "артикул" → первая по id строка артикула (она же каноническая —
 *   правило sitemap-parts: наименьший id среди строк артикула).
 * - Ключ обязан совпасть с каноническим слагом строки. Иначе карточка отвечает 301:
 *   "id-N" у строки с артикулом уходит на артикул, "артикул--название" — на артикул.
 *   Адрес с редиректом в сайтмапе — ошибка.
 * - Без цены карточка закрыта noindex для всех (hasPrice) — в карту не идёт.
 */
export function demandPartRow(key: string, rows: DemandPartRows): DemandPartRow | null {
  const { partNumber, productId } = parsePartSlug(key);
  const row =
    productId !== null
      ? rows.byId.get(productId)
      : partNumber
        ? rows.firstByPartNumber.get(partNumber)
        : undefined;
  if (!row) return null;
  if (generatePartSlug(row.part_number, null, "ru", row.id) !== key) return null;
  if (!hasPrice(row.price_krw)) return null;
  return row;
}

/**
 * Записи карты запчастей: язык за языком (ru, затем en), ключи — в порядке списка.
 * lastmod — по правилу sitemap-parts (partLastmod); contentDates — даты экспертных
 * блоков по артикулу (getPartContentDates).
 */
export function googlePartUrls(
  keys: DemandKeys,
  rows: DemandPartRows,
  contentDates: Readonly<Record<string, string>>
): SitemapUrl[] {
  const urls: SitemapUrl[] = [];
  for (const lang of GOOGLE_DEMAND_LANGS) {
    for (const key of keys[lang]) {
      const row = demandPartRow(key, rows);
      if (!row) continue;
      urls.push({
        // Сегмент кодируется, экранирование под XML — в buildUrlsetXml.
        loc: `${SITE_URL}/${lang}/parts/${encodeURIComponent(key)}`,
        lastmod: partLastmod(
          row.scraped_at,
          row.part_number ? contentDates[row.part_number] : undefined
        ),
      });
    }
  }
  return urls;
}

// ─── Машины ──────────────────────────────────────────────────────────────────

/** Id Encar из ключей спроса, прошедшие проверку формата (мусор в базу не идёт). */
export function validDemandCarIds(keys: DemandKeys): string[] {
  return uniqueDemandKeys(keys).filter((id) => ENCAR_ID_RE.test(id));
}

/**
 * Записи карты машин. live — машины из cars_seen, живые по правилу сайтмапа каталога
 * (catalogSitemapDb.ts: sold_at IS NULL и, в режиме "fresh", свежий last_seen_at).
 * lastmod — как в sitemap-catalog: дата, когда машину впервые увидели (carLastmod).
 */
export function googleCarUrls(
  keys: DemandKeys,
  live: ReadonlyMap<string, SitemapCar>
): SitemapUrl[] {
  const urls: SitemapUrl[] = [];
  for (const lang of GOOGLE_DEMAND_LANGS) {
    for (const id of keys[lang]) {
      if (!ENCAR_ID_RE.test(id)) continue;
      const car = live.get(id);
      if (!car) continue;
      urls.push({
        loc: carUrl(lang, id),
        lastmod: car.first_seen_at ? carLastmod(car) : undefined,
      });
    }
  }
  return urls;
}

// ─── Поколения (fitment) ─────────────────────────────────────────────────────

/**
 * Порог индексации страницы поколения: меньше деталей — страница отдаёт noindex
 * (GEN_MIN_PARTS в fitment/[brand]/[slug]/page.tsx, MIN_PARTS в sitemap-fitment.xml).
 */
export const FITMENT_MIN_PARTS = 10;

/** "<brand>/<slug>" → части; ключ другой формы — null. */
export function parseFitmentKey(key: string): { brand: string; slug: string } | null {
  const parts = key.split("/");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return { brand: parts[0], slug: parts[1] };
}

/**
 * Записи карты поколений. indexable — ключи "<brand>/<slug>" поколений из vehicles
 * с parts_count ≥ FITMENT_MIN_PARTS.
 */
export function googleFitmentUrls(keys: DemandKeys, indexable: ReadonlySet<string>): SitemapUrl[] {
  const urls: SitemapUrl[] = [];
  for (const lang of GOOGLE_DEMAND_LANGS) {
    for (const key of keys[lang]) {
      const parsed = parseFitmentKey(key);
      if (!parsed || !indexable.has(key)) continue;
      urls.push({
        loc: `${SITE_URL}/${lang}/fitment/${encodeURIComponent(parsed.brand)}/${encodeURIComponent(parsed.slug)}`,
      });
    }
  }
  return urls;
}
