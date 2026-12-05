/**
 * Service worker de QA Tracker.
 *
 * - Archivos de la app (HTML, CSS, JS, íconos): se sirven desde la caché → abre al instante.
 * - Datos (Apps Script / Google Sheets) e imágenes de Drive: NUNCA pasan por aquí
 *   (otro origen), siempre van a la red para no mostrar información vieja.
 * - Versiones: cuando la página lo pide (`check-update`), se compara cada archivo
 *   guardado con el publicado. Si alguno cambió, se guardan TODOS los cambiados
 *   juntos y se avisa a la página ("Hay una nueva versión"). Así no hay que
 *   cambiar ningún número de versión a mano en cada despliegue.
 */
const CACHE = 'qa-tracker-app-v1'; // cambiar solo si cambia la estrategia de este archivo

/** Se descargan al instalar (los que falten se guardan la primera vez que se usen). */
const PRECACHE = [
  './index.html',
  './manifest.webmanifest',
  './assets/favicon.svg',
  './assets/icons/icon-192.png',
  './css/base.css',
  './css/charts.css',
  './css/components.css',
  './css/layout.css',
  './css/report.css',
  './css/tokens.css',
  './js/charts/bars.js',
  './js/charts/donut.js',
  './js/charts/legend.js',
  './js/charts/tooltip.js',
  './js/config.js',
  './js/core/actions.js',
  './js/core/autoRefresh.js',
  './js/core/selectors.js',
  './js/core/store.js',
  './js/domain/models.js',
  './js/domain/report.js',
  './js/main.js',
  './js/services/imageService.js',
  './js/services/preferences.js',
  './js/services/pwa.js',
  './js/services/remoteAdapter.js',
  './js/services/repository.js',
  './js/services/settings.js',
  './js/ui/aboutDialog.js',
  './js/ui/badges.js',
  './js/ui/bugDetail.js',
  './js/ui/bugForm.js',
  './js/ui/confirm.js',
  './js/ui/drawer.js',
  './js/ui/formKit.js',
  './js/ui/icons.js',
  './js/ui/imagePicker.js',
  './js/ui/installPrompt.js',
  './js/ui/lightbox.js',
  './js/ui/listEditor.js',
  './js/ui/modal.js',
  './js/ui/pagination.js',
  './js/ui/reportDialog.js',
  './js/ui/settingsForm.js',
  './js/ui/shortcuts.js',
  './js/ui/sprintForm.js',
  './js/ui/theme.js',
  './js/ui/toast.js',
  './js/ui/transitionDialog.js',
  './js/utils/dom.js',
  './js/utils/format.js',
  './js/utils/id.js',
  './js/utils/richText.js',
  './js/views/bugBoard.js',
  './js/views/bugCard.js',
  './js/views/bugList.js',
  './js/views/header.js',
  './js/views/reportPrint.js',
  './js/views/sidebar.js',
  './js/views/statsPanel.js',
  './js/views/teamView.js',
];

const SCOPE = new URL('./', self.location).href;
const INDEX = new URL('./index.html', self.location).href;

/** La app es de una sola página: "/" e "/index.html" (con o sin #ruta) son la misma entrada. */
function cacheKey(request) {
  const url = new URL(request.url);
  url.hash = '';
  url.search = '';
  return url.href === SCOPE ? INDEX : url.href;
}

const fresh = (url) => fetch(url, { cache: 'no-cache' });

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Uno a uno: un archivo que falle no debe impedir la instalación
    await Promise.allSettled(PRECACHE.map(async (path) => {
      const url = new URL(path, self.location).href;
      const response = await fresh(url);
      if (response.ok) await cache.put(url, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('qa-tracker-') && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(SCOPE)) return; // datos e imágenes: red directa
  if (new URL(request.url).pathname.endsWith('/sw.js')) return;
  event.respondWith(cacheFirst(request));
});

async function cacheFirst(request) {
  const key = cacheKey(request);
  const cache = await caches.open(CACHE);
  const cached = await cache.match(key);
  if (cached) return cached;
  try {
    const response = await fresh(key);
    if (response.ok && response.type === 'basic') await cache.put(key, response.clone());
    return response;
  } catch (err) {
    // Sin conexión y sin copia: para la página principal, nada que mostrar
    return Response.error();
  }
}

/* Comprobación de versión --------------------------------------------------- */

let checking = null;

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'check-update') return;
  checking ??= checkForUpdate().finally(() => { checking = null; });
  event.waitUntil(checking);
});

async function sameContent(a, b) {
  const etagA = a.headers.get('etag');
  if (etagA && etagA === b.headers.get('etag')) return true;
  const [x, y] = await Promise.all([a.clone().arrayBuffer(), b.clone().arrayBuffer()]);
  if (x.byteLength !== y.byteLength) return false;
  const va = new Uint8Array(x);
  const vb = new Uint8Array(y);
  for (let i = 0; i < va.length; i++) if (va[i] !== vb[i]) return false;
  return true;
}

async function checkForUpdate() {
  const cache = await caches.open(CACHE);
  const requests = await cache.keys();
  let changed;
  try {
    changed = (await Promise.all(requests.map(async (req) => {
      const [cached, response] = await Promise.all([cache.match(req), fresh(req.url)]);
      if (response.status === 404) return null; // archivo retirado: se ignora
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return (await sameContent(cached, response)) ? null : [req, response];
    }))).filter(Boolean);
  } catch {
    return; // sin conexión o error: se reintentará más tarde, sin mezclar versiones
  }
  if (!changed.length) return;

  // Todos los cambiados juntos: la próxima carga usa la versión nueva completa
  await Promise.all(changed.map(([req, response]) => cache.put(req, response)));
  const clients = await self.clients.matchAll({ type: 'window' });
  clients.forEach((client) => client.postMessage({ type: 'update-available' }));
}
