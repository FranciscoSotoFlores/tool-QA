/**
 * Punto de entrada: conecta store, vistas, acciones y enrutado por hash.
 *
 * Capas:
 *   domain/   → reglas de negocio puras
 *   services/ → acceso a datos (Google Sheets vía Apps Script) e imágenes
 *   core/     → estado global, selectores y acciones (casos de uso)
 *   views/    → render de las secciones de la página a partir del estado
 *   ui/       → componentes reutilizables (modal, formularios, toast…)
 *   charts/   → gráficos SVG
 */
import { APP_CONFIG } from './config.js';
import { store } from './core/store.js';
import { startAutoRefresh } from './core/autoRefresh.js';
import * as actions from './core/actions.js';
import { getBugById, getSelectedSprint, getSprintById, getBugsBySprint, isQa } from './core/selectors.js';
import { debounce, h, icon, qs } from './utils/dom.js';
import { pluralize } from './utils/format.js';
import { getAvailableTransitions, getCategoryLabel, ROLES } from './domain/models.js';
import { renderSidebar, sprintHref } from './views/sidebar.js';
import { renderHeader } from './views/header.js';
import { renderStats } from './views/statsPanel.js';
import { renderBugList } from './views/bugList.js';
import { renderTeam } from './views/teamView.js';
import { initTheme } from './ui/theme.js';
import { initDrawer } from './ui/drawer.js';
import { toast } from './ui/toast.js';
import { confirmDialog } from './ui/confirm.js';
import { openSprintForm } from './ui/sprintForm.js';
import { openBugForm } from './ui/bugForm.js';
import { openBugDetail } from './ui/bugDetail.js';
import { runTransition } from './ui/transitionDialog.js';
import { openSettings } from './ui/settingsForm.js';
import { openAbout } from './ui/aboutDialog.js';
import { openReportDialog } from './ui/reportDialog.js';
import { injectIconSprite } from './ui/icons.js';
import { initShortcuts } from './ui/shortcuts.js';
import { initInstallPrompt } from './ui/installPrompt.js';
import { registerServiceWorker } from './services/pwa.js';

// Primero los iconos: el HTML estático y las vistas los referencian con <use href="#i-…">
injectIconSprite();

/* Enrutado por hash: #overview | #sprint/<id> | #bug/<id> (enlace de los correos) */

const bugFromHash = () => {
  const match = location.hash.match(/^#bug\/(.+)$/);
  return match ? decodeURIComponent(match[1]) : null;
};
/** Bug pedido por enlace: se abre en cuanto los datos estén cargados. */
let pendingBugLink = bugFromHash();

function openPendingBugLink(state) {
  if (!pendingBugLink || state.status !== 'ready') return;
  const id = pendingBugLink;
  pendingBugLink = null;
  // Fuera del ciclo de notificación del store
  queueMicrotask(() => {
    const bug = getBugById(store.get(), id);
    if (!bug) return toast('Ese bug ya no existe.', { type: 'error' });
    actions.selectView(bug.sprintId);
    ACTIONS['open-bug'](bug.id);
  });
}

function viewFromHash() {
  if (location.hash === '#team') return 'team';
  const match = location.hash.match(/^#sprint\/(.+)$/);
  return match ? decodeURIComponent(match[1]) : 'overview';
}
const hashForView = (view) => (view === 'overview' || view === 'team' ? `#${view}` : sprintHref(view));

window.addEventListener('hashchange', () => {
  pendingBugLink = bugFromHash();
  if (pendingBugLink) return openPendingBugLink(store.get());
  const view = viewFromHash();
  if (view !== store.get().selected) actions.selectView(view);
  qs('#main').focus({ preventScroll: true });
});

/* Render memoizado: cada sección se repinta solo si cambian sus dependencias */

function memo(render, deps) {
  let previous = null;
  const fn = (state) => {
    const next = deps(state);
    if (previous && next.every((d, i) => d === previous[i])) return;
    previous = next;
    render(state);
  };
  fn.force = (state) => { previous = deps(state); render(state); };
  return fn;
}

const renderers = {
  sidebar: memo(renderSidebar, (s) => [s.status, s.sprints, s.bugs, s.selected, s.me]),
  header: memo(renderHeader, (s) => [s.status, s.sprints, s.bugs, s.selected, s.error, s.me, s.catalog, s.teamSprint]),
  team: memo(renderTeam, (s) => [s.status, s.sprints, s.bugs, s.selected, s.me, s.catalog, s.teamSprint]),
  stats: memo(renderStats, (s) => [s.status, s.sprints, s.bugs, s.selected]),
  bugs: memo(renderBugList, (s) => [
    s.status, s.bugs, s.catalog, s.me, s.selected, s.filter, s.statusFilter, s.query, s.assigneeFilter, s.categoryFilter, s.pendingIds, s.page, s.layout,
  ]),
};

/** Usuario conectado + rol en <body data-role> (la CSS oculta lo que es solo de QA). */
let lastMe;
function renderUser({ me }) {
  if (me === lastMe) return;
  lastMe = me;
  document.body.dataset.role = me?.role ?? '';
  const chip = qs('#user-chip');
  chip.hidden = !me;
  if (!me) return chip.replaceChildren();
  chip.classList.toggle('user-chip--warning', me.legacy);
  chip.title = me.legacy
    ? 'Estás usando el token compartido antiguo. Pide tu token personal y cámbialo en Configuración.'
    : `Conectado como ${me.name} (${ROLES[me.role]}). Clic para cambiar de token.`;
  chip.setAttribute('aria-label', chip.title);
  chip.replaceChildren(
    icon(me.legacy ? 'alert' : 'user'),
    h('span', { class: 'user-chip__name' }, me.legacy ? 'Token compartido' : me.name.split(' ').slice(0, 2).join(' ')),
    h('span', { class: 'user-chip__role' }, ROLES[me.role]),
  );
}

store.subscribe((state) => {
  openPendingBugLink(state);
  renderUser(state);
  Object.values(renderers).forEach((render) => render(state));
  const hash = hashForView(state.selected);
  if (state.status === 'ready' && location.hash !== hash) history.replaceState(null, '', hash);
});

/* Acciones delegadas: cualquier elemento con data-action ------------------- */

const withBug = (fn) => (id) => {
  const bug = getBugById(store.get(), id);
  if (bug) return fn(bug);
};

const ACTIONS = {
  'open-settings': () => openSettings(),
  about: () => openAbout(),
  'export-report': () => openReportDialog(store.get()),
  retry: () => actions.loadData(),

  'new-sprint': () => openSprintForm(),
  'edit-sprint': (id) => openSprintForm(getSprintById(store.get(), id)),
  'delete-sprint': async (id) => {
    const state = store.get();
    const sprint = getSprintById(state, id);
    const count = getBugsBySprint(state, id).length;
    await confirmDialog({
      title: 'Eliminar sprint',
      message: `Se eliminará "${sprint.name}"${count ? ` junto con ${pluralize(count, 'bug')} y sus evidencias` : ''}. Esta acción no se puede deshacer.`,
      busyText: 'Eliminando sprint…',
      busyMessage: count
        ? `Eliminando el sprint, ${pluralize(count, 'bug')} y sus evidencias. Puede tardar unos segundos.`
        : 'Eliminando los datos del sprint. Puede tardar unos segundos.',
      onConfirm: () => actions.removeSprint(id),
    });
  },

  'new-bug': () => {
    const sprint = getSelectedSprint(store.get());
    if (sprint) openBugForm({ sprintId: sprint.id, catalog: store.get().catalog });
  },
  'open-bug': withBug((bug) => openBugDetail(bug.id, {
    sprintName: getSprintById(store.get(), bug.sprintId)?.name ?? '',
    categoryLabel: getCategoryLabel(store.get().catalog, bug.category),
    onEdit: (b) => ACTIONS['edit-bug'](b.id),
    onDelete: (b) => run(ACTIONS['delete-bug'], b.id),
  })),
  'edit-bug': withBug((bug) => openBugForm({ sprintId: bug.sprintId, bug, catalog: store.get().catalog })),
  'delete-bug': withBug(async (bug) => {
    await confirmDialog({
      title: 'Eliminar bug',
      message: `Se eliminará "${bug.title}"${bug.images?.length ? ' y sus imágenes de evidencia' : ''}. Esta acción no se puede deshacer.`,
      busyText: 'Eliminando bug…',
      busyMessage: bug.images?.length
        ? 'Eliminando el bug y sus evidencias. Puede tardar unos segundos.'
        : 'Eliminando los datos del bug. Puede tardar unos segundos.',
      onConfirm: () => actions.removeBug(bug.id),
    });
  }),
  'show-all-statuses': () => actions.setStatusFilter(''),
  transition: (id, { transition }) => {
    const state = store.get();
    const bug = getBugById(state, id);
    const t = bug && getAvailableTransitions(bug, state.me).find((x) => x.key === transition);
    if (t) return runTransition(bug, t);
  },
};

// Disponibles aunque no haya conexión con Google Sheets
const CONNECTION_ACTIONS = new Set(['open-settings', 'retry', 'about']);
/** Acciones que el backend solo permite a QA (la interfaz además las oculta). */
const QA_ACTIONS = new Set(['new-sprint', 'edit-sprint', 'delete-sprint', 'new-bug', 'edit-bug', 'delete-bug', 'export-report']);

async function run(handler, id, data = {}) {
  try {
    await handler(id, data);
  } catch (err) {
    toast(err.message, { type: 'error' });
  }
}

document.addEventListener('click', (e) => {
  const trigger = e.target.closest('[data-action]');
  if (!trigger || trigger.disabled) return;
  const action = trigger.dataset.action;
  const handler = ACTIONS[action];
  if (!handler) return;
  e.preventDefault();

  // Sin conexión con el servidor solo se permite configurar o reintentar
  const { status } = store.get();
  if (!CONNECTION_ACTIONS.has(action) && status !== 'ready') {
    if (status === 'unconfigured') openSettings();
    else if (status === 'error') toast('No hay conexión con el servidor. Reintenta en unos segundos o revisa tu configuración.', { type: 'error' });
    return;
  }
  if (QA_ACTIONS.has(action) && !isQa(store.get())) {
    toast('Solo QA puede hacer esto.', { type: 'error' });
    return;
  }
  run(handler, trigger.dataset.id, { ...trigger.dataset });
});

/* Controles persistentes de la sección de bugs --------------------------- */

const search = qs('#search');
search.addEventListener('input', debounce(() => actions.setQuery(search.value), 150));
qs('#filter').addEventListener('click', (e) => {
  const button = e.target.closest('[data-filter]');
  if (button) actions.setFilter(button.dataset.filter);
});
qs('#filter-status').addEventListener('change', (e) => actions.setStatusFilter(e.target.value));
qs('#filter-assignee').addEventListener('change', (e) => actions.setAssigneeFilter(e.target.value));
qs('#filter-category').addEventListener('change', (e) => actions.setCategoryFilter(e.target.value));
qs('#team-sprint').addEventListener('change', (e) => actions.setTeamSprint(e.target.value));
qs('#layout-toggle').addEventListener('click', (e) => {
  const button = e.target.closest('[data-layout]');
  if (button) actions.setLayout(button.dataset.layout);
});
// Esc en la búsqueda: primero la limpia; si ya está vacía, sale del campo
search.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (search.value) {
    search.value = '';
    actions.setQuery('');
  } else {
    search.blur();
  }
});

/* Atajos de teclado: N = nuevo bug, / = buscar (Esc lo manejan los modales y el menú) */

initShortcuts({
  n: () => {
    const state = store.get();
    if (state.status !== 'ready' || !isQa(state)) return;
    if (!getSelectedSprint(state)) return toast('Abre un sprint para reportar un bug.');
    ACTIONS['new-bug']();
  },
  '/': () => {
    if (qs('#bugs-section').hidden) return;
    search.focus();
    search.select();
  },
});
qs('#clear-filters').addEventListener('click', () => {
  actions.clearFilters();
  search.focus();
});
qs('#bug-pagination').addEventListener('click', (e) => {
  const button = e.target.closest('[data-page]');
  if (!button || button.disabled) return;
  const page = Number(button.dataset.page);
  actions.setPage(page);
  // Lleva la vista al inicio de la lista y mantiene el foco en la paginación
  const title = qs('#bugs-title');
  if (title.getBoundingClientRect().top < 0) {
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    title.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
  }
  qs(`#bug-pagination [data-page="${page}"][aria-current="page"]`)?.focus({ preventScroll: true });
});

/* Gráficos responsivos: se redibujan si cambia el ancho -------------------- */

let lastWidth = 0;
const redrawCharts = debounce(() => renderers.stats.force(store.get()), 120);
new ResizeObserver(([entry]) => {
  const width = Math.round(entry.contentRect.width);
  if (width && width !== lastWidth) {
    if (lastWidth) redrawCharts();
    lastWidth = width;
  }
}).observe(qs('#main'));

/* Arranque ---------------------------------------------------------------- */

initTheme(qs('#btn-theme'));
initInstallPrompt(qs('#btn-install'));
// PWA: la app se guarda en caché y avisa cuando hay una versión nueva publicada
registerServiceWorker({
  onUpdate: () => toast('Hay una nueva versión de QA Tracker.', {
    timeout: 0,
    action: { label: 'Actualizar', onClick: () => location.reload() },
  }),
});
initDrawer({ sidebar: qs('#sidebar'), toggle: qs('#btn-menu'), backdrop: qs('#sidebar-backdrop') });
store.set({ selected: viewFromHash() });
actions.restoreLayout();
actions.loadData().then(() => {
  // Primera visita sin conexión: abre directamente la configuración
  if (store.get().status === 'unconfigured') openSettings();
});

// Trae los cambios de los demás cada minuto. Con un modal abierto (formulario,
// detalle, confirmación) espera a que se cierre para no cambiar nada bajo el usuario.
startAutoRefresh({
  intervalMs: APP_CONFIG.autoRefreshMs,
  refresh: actions.refreshData,
  canRun: () => !document.querySelector('dialog[open]'),
});
