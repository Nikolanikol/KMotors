// Предохранитель прямого пути к api.encar.com.
//
// ⚠️ Зачем. С сервера прямой путь бывает закрыт целиком: замер 04.12.2026 —
// ~3 200 прямых запросов за 30 минут и ни одного ответа (Encar отказывает IP сервера
// сразу, а из Кореи те же машины отдаёт за 0,07 с). Тогда каждый заход на карточку
// тратил 3–4 заведомо пустых запроса (данные, история, осмотр, проба в middleware) и
// столько же строк в лог, а настоящие ошибки — бота, Supabase — тонули в этом шуме.
//
// Правило. FAILS_TO_OPEN сбоев подряд → OPEN_MS прямой путь не пробуем вовсе:
// данные машины берём сразу из прокси, история / осмотр / проба отвечают «нет
// данных» без запроса (своего пути через прокси у них пока нет). Когда пауза
// истекла — ровно ОДИН пробный запрос: ответил — путь снова открыт, нет — ещё
// OPEN_MS. Снимет Encar блокировку — сайт заметит это сам, без выкладки.
//
// Сбой — исключение fetch (сеть, таймаут), HTML-страница блокировки или не-2xx кроме
// честного 404. Любой ответ Encar по существу, включая 404 «продана / листа нет», —
// путь жив.
//
// Состояние — в памяти процесса. У middleware (edge-песочница) и у серверного рендера
// свои копии модуля, значит и свои предохранители — так и задумано. Задачи cron
// (scripts/cron) идут отдельным процессом и этот модуль не используют.

export const FAILS_TO_OPEN = 5;
export const OPEN_MS = 30 * 60 * 1000;
/** Пробный запрос, так и не отчитавшийся за это время, перестаёт держать остальных. */
export const TRIAL_MS = 60 * 1000;

let fails = 0;
let openUntil = 0;
let trialSince = 0;

/** Только для тестов. */
export function resetEncarDirect(): void {
  fails = 0;
  openUntil = 0;
  trialSince = 0;
}

/** Можно ли сейчас идти в Encar напрямую. После паузы пускает один пробный запрос. */
export function encarDirectAllowed(now: number = Date.now()): boolean {
  if (fails < FAILS_TO_OPEN) return true;
  if (now < openUntil) return false;
  if (trialSince && now - trialSince < TRIAL_MS) return false;
  trialSince = now;
  return true;
}

/**
 * Итог прямого запроса. `reason` — короткая причина сбоя (имя ошибки и код), она
 * попадает в лог один раз — при закрытии пути, а не на каждый заход.
 */
export function reportEncarDirect(ok: boolean, reason = "", now: number = Date.now()): void {
  trialSince = 0;
  if (ok) {
    if (fails >= FAILS_TO_OPEN) console.info("[encar] прямой путь снова отвечает");
    fails = 0;
    openUntil = 0;
    return;
  }
  fails++;
  if (fails < FAILS_TO_OPEN) return;
  const wasOpen = now < openUntil;
  openUntil = now + OPEN_MS;
  if (!wasOpen) {
    console.warn(
      `[encar] прямой путь недоступен (${fails} сбоев подряд${reason ? `, последний: ${reason}` : ""}) — ` +
        `${OPEN_MS / 60_000} мин без него: данные машины через прокси, история, осмотр и проба пропускаются`,
    );
  }
}

/** «TypeError: fetch failed (ECONNRESET)» — имя, сообщение и код из `cause`, если он есть. */
export function encarFailureReason(e: unknown): string {
  const err = e as { name?: string; message?: string; cause?: { code?: string; name?: string } } | null;
  if (!err) return "unknown";
  const code = err.cause?.code || err.cause?.name;
  return `${err.name ?? "Error"}: ${err.message ?? ""}${code ? ` (${code})` : ""}`.slice(0, 160);
}
