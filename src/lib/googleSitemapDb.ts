// Сайтмапы для Google: запросы к Supabase под ключи спроса. Правила отбора —
// googleSitemap.ts. Каждая функция при сбое базы БРОСАЕТ: маршрут отвечает 503, а не
// файлом с дырами (обрезанная карта для Google выглядит как «этих URL больше нет»).
import { freshCutoffIso, type SitemapCar } from "@/lib/catalogSitemap";
import { resolveSitemapScope } from "@/lib/catalogSitemapDb";
import {
  FITMENT_MIN_PARTS,
  parseFitmentKey,
  partLookups,
  type DemandPartRow,
  type DemandPartRows,
} from "@/lib/googleSitemap";
import { createServerClient } from "@/lib/supabase";

// Пачка значений для .in(): список уходит в адрес запроса, длинный URL режется
// (тот же размер, что в sitemap-parts/[page]).
const IN_CHUNK = 150;
// Строк за запрос: PostgREST отдаёт не больше 1 000.
const PAGE = 1_000;

type QueryResult = PromiseLike<{ data: unknown; error: { message: string } | null }>;

/**
 * Все строки по списку значений: пачками по IN_CHUNK, внутри пачки — страницами по
 * PAGE. run обязан сортировать по УНИКАЛЬНОМУ ключу (правило .range() из CLAUDE.md),
 * иначе строки теряются между страницами. Сбой — исключение.
 */
async function fetchIn<T, V>(
  values: readonly V[],
  run: (chunk: V[], from: number, to: number) => QueryResult
): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < values.length; i += IN_CHUNK) {
    const chunk = values.slice(i, i + IN_CHUNK);
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await run(chunk, from, from + PAGE - 1);
      if (error) throw new Error(error.message);
      const rows = (data as T[] | null) ?? [];
      out.push(...rows);
      if (rows.length < PAGE) break;
    }
  }
  return out;
}

const PART_COLUMNS = "id, part_number, price_krw, scraped_at";

/** Строки parts_products под ключи спроса запчастей. */
export async function loadDemandPartRows(keys: Iterable<string>): Promise<DemandPartRows> {
  const { ids, partNumbers } = partLookups(keys);
  const supabase = createServerClient();
  const [idRows, pnRows] = await Promise.all([
    fetchIn<DemandPartRow, number>(ids, (chunk, from, to) =>
      supabase
        .from("parts_products")
        .select(PART_COLUMNS)
        .in("id", chunk)
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchIn<DemandPartRow, string>(partNumbers, (chunk, from, to) =>
      supabase
        .from("parts_products")
        .select(PART_COLUMNS)
        .in("part_number", chunk)
        .order("id", { ascending: true })
        .range(from, to)
    ),
  ]);

  const byId = new Map(idRows.map((r) => [r.id, r] as const));
  // Строки идут по возрастанию id, а артикул целиком лежит в одной пачке, поэтому
  // первая встреченная строка артикула — с наименьшим id: её показывает карточка,
  // и она же каноническая (правило sitemap-parts/[page]).
  const firstByPartNumber = new Map<string, DemandPartRow>();
  for (const r of pnRows) {
    if (r.part_number && !firstByPartNumber.has(r.part_number)) firstByPartNumber.set(r.part_number, r);
  }
  return { byId, firstByPartNumber };
}

/**
 * Живые машины из списка id — по тому же правилу, что сайтмап каталога
 * (resolveSitemapScope): "fresh" — sold_at IS NULL и last_seen_at ≥ граница свежести;
 * "all" (крон встал, свежих мало) — только sold_at IS NULL.
 */
export async function loadLiveDemandCars(
  ids: readonly string[],
  now = Date.now()
): Promise<Map<string, SitemapCar>> {
  const scope = await resolveSitemapScope(now);
  if (!scope) throw new Error("cars_seen: счётчик живых машин не ответил");
  const cutoff = freshCutoffIso(now);
  const supabase = createServerClient();
  const rows = await fetchIn<SitemapCar, string>(ids, (chunk, from, to) => {
    let q = supabase
      .from("cars_seen")
      .select("encar_id, first_seen_at, last_seen_at")
      .in("encar_id", chunk)
      .is("sold_at", null);
    if (scope.mode === "fresh") q = q.gte("last_seen_at", cutoff);
    return q.order("encar_id", { ascending: true }).range(from, to);
  });
  return new Map(rows.map((car) => [String(car.encar_id), car] as const));
}

/** Ключи "<brand>/<slug>" поколений, чьи страницы индексируемы (parts_count ≥ порога). */
export async function loadIndexableFitmentKeys(keys: Iterable<string>): Promise<Set<string>> {
  const slugs = new Set<string>();
  for (const key of keys) {
    const parsed = parseFitmentKey(key);
    if (parsed) slugs.add(parsed.slug);
  }
  const supabase = createServerClient();
  const rows = await fetchIn<{ brand: string; slug: string }, string>(
    [...slugs],
    (chunk, from, to) =>
      supabase
        .from("vehicles")
        .select("id, brand, slug")
        .in("slug", chunk)
        .gte("parts_count", FITMENT_MIN_PARTS)
        .order("id", { ascending: true })
        .range(from, to)
  );
  return new Set(rows.map((v) => `${v.brand}/${v.slug}`));
}
