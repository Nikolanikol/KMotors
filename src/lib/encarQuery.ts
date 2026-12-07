/**
 * Экранирование запроса Encar (`q=`) для подстановки в URL.
 *
 * ⚠️ Названия пунктов фильтра содержат «+» — все гибриды: «가솔린+전기 2500cc»,
 * «디젤+전기», «LPG+전기». Сырой «+» в строке запроса читается как ПРОБЕЛ: Encar
 * искал «가솔린 전기 2500cc», находил 0 машин, а у уровня «Модификация» не было
 * вариантов вовсе (у Kia Carnival 4 поколения это 49% машин). То же ломают «&» и
 * «#»: они обрывают значение `q`.
 *
 * ⚠️ «%» НЕ экранируем намеренно: часть запросов приходит уже закодированной
 * (`Simple.keyword(%EA%B0…)` в getString, запросы savedSearches/similarCars) —
 * повторное кодирование испортило бы их. В готовой строке «+», «&» и «#» в сыром
 * виде встретиться не могут, поэтому замена безопасна для обоих видов.
 */
export function escapeEncarQuery(query: string): string {
  return query.replace(/[+&#]/g, (ch) => encodeURIComponent(ch));
}

const ENCAR_SEARCH_RE = /^https:\/\/api\.encar\.com\/search\/car\/list\/(?:general|premium)\?/;
const PROXY_CATALOG = "https://encar-proxy-main.onrender.com/api/catalog?";

/**
 * Тот же поиск, но через прокси на Render: запасной путь, когда Encar не пускает
 * сервер. Не поисковый адрес Encar — `null`.
 *
 * ⚠️ Пустое смещение в `sr` (`|ModifiedDate||20`) Encar принимает, а прокси отвечает
 * 400 «malformed sr parameter» — так записаны карусели модельных страниц
 * (`src/data/model-pages.ts`). Подставляем 0.
 */
export function toProxyCatalogUrl(url: string): string | null {
  if (!ENCAR_SEARCH_RE.test(url)) return null;
  return url
    .replace(ENCAR_SEARCH_RE, PROXY_CATALOG)
    .replace(/([?&]sr=%7C[^&%]*%7C)(%7C)/i, (_, head: string, tail: string) => `${head}0${tail}`);
}
