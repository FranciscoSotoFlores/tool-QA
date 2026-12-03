/**
 * Programa actualizaciones periódicas mientras la pestaña está visible.
 * - Con la pestaña oculta no consulta (ahorra cuota de Apps Script); al volver,
 *   actualiza enseguida si ya pasó el intervalo.
 * - Si en ese momento no se puede (`canRun` = false, p. ej. hay un modal abierto),
 *   reintenta pronto en lugar de esperar otro intervalo completo.
 */
const RETRY_MS = 5_000;

export function startAutoRefresh({ intervalMs, refresh, canRun = () => true }) {
  let timer = null;
  let lastRun = Date.now();

  const schedule = (ms) => {
    clearTimeout(timer);
    timer = document.hidden ? null : setTimeout(tick, ms);
  };

  async function tick() {
    if (document.hidden) return;
    if (!canRun()) return schedule(RETRY_MS);
    lastRun = Date.now();
    try {
      await refresh();
    } finally {
      schedule(intervalMs);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return schedule();
    const elapsed = Date.now() - lastRun;
    schedule(Math.max(0, intervalMs - elapsed));
  });
  // Al recuperar la conexión, actualiza en cuanto se pueda
  window.addEventListener('online', () => schedule(0));

  schedule(intervalMs);
  return { stop: () => clearTimeout(timer) };
}
