/**
 * Registro del service worker y comprobación de nuevas versiones de la app.
 * La comprobación se hace al abrir, al volver a la pestaña (como mucho cada
 * 15 min) y cada 30 min mientras está abierta.
 */
const CHECK_EVERY_MS = 30 * 60_000;
const MIN_GAP_MS = 15 * 60_000;
const FIRST_CHECK_MS = 3_000;

/** @param {{ onUpdate: () => void }} options */
export function registerServiceWorker({ onUpdate }) {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;

  let notified = false;
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type !== 'update-available' || notified) return;
    notified = true;
    onUpdate();
  });

  let lastCheck = 0;
  const check = async () => {
    const registration = await navigator.serviceWorker.ready;
    lastCheck = Date.now();
    registration.active?.postMessage({ type: 'check-update' });
    registration.update().catch(() => {}); // también revisa si cambió el propio sw.js
  };

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* sin PWA: la app funciona igual */ });
    setTimeout(check, FIRST_CHECK_MS);
    setInterval(() => { if (!document.hidden) check(); }, CHECK_EVERY_MS);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - lastCheck > MIN_GAP_MS) check();
  });
}
