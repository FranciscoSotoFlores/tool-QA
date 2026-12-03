/**
 * Acciones: orquestan repositorio + store + notificaciones.
 * Las vistas solo llaman a estas funciones; nunca hablan con el repositorio.
 */
import { store } from './store.js';
import { DEFAULT_STATUS_FILTER, getSprintById, isFixedView } from './selectors.js';
import { getRepository, NotConfiguredError } from '../services/repository.js';
import { getPreference, setPreference } from '../services/preferences.js';
import { normalizeCatalog, normalizeUser, sortBugs, sortSprints, TRANSITIONS } from '../domain/models.js';
import { toast } from '../ui/toast.js';

const repo = () => getRepository();

function replaceById(list, item) {
  return list.map((x) => (x.id === item.id ? item : x));
}

function setPending(id, on) {
  store.set((s) => {
    const pendingIds = new Set(s.pendingIds);
    if (on) pendingIds.add(id);
    else pendingIds.delete(id);
    return { pendingIds };
  });
}

/* Navegación ------------------------------------------------------------ */

export function selectView(view) {
  const state = store.get();
  // Mientras se cargan los datos no se puede validar el sprint: se acepta y
  // loadData() lo corrige a 'overview' si al final no existe.
  const valid = isFixedView(view) || state.status !== 'ready' || getSprintById(state, view);
  store.set({ selected: valid ? view : 'overview', ...CLEAR_FILTERS });
}

const CLEAR_FILTERS = Object.freeze({ query: '', filter: 'all', statusFilter: DEFAULT_STATUS_FILTER, assigneeFilter: '', categoryFilter: '', page: 1 });

// Cambiar un filtro o la búsqueda vuelve a la primera página
// Mi bandeja muestra todo lo que espera tu acción (pendientes, en progreso o por verificar),
// así que quita el filtro de estado; al volver a "Todos" se recupera el de por defecto.
export const setFilter = (filter) =>
  store.set({ filter, statusFilter: filter === 'mine' ? '' : DEFAULT_STATUS_FILTER, page: 1 });
export const setStatusFilter = (statusFilter) => store.set({ statusFilter, page: 1 });
export const setQuery = (query) => store.set({ query, page: 1 });
export const setAssigneeFilter = (assigneeFilter) => store.set({ assigneeFilter, page: 1 });
export const setCategoryFilter = (categoryFilter) => store.set({ categoryFilter, page: 1 });
export const setPage = (page) => store.set({ page });
export const setTeamSprint = (teamSprint) => store.set({ teamSprint });

/* Vista de la sección de bugs: lista o tablero (se recuerda en este navegador) */
const LAYOUTS = ['list', 'board'];
export const restoreLayout = () => store.set({ layout: getPreference('layout', LAYOUTS, 'list') });
export function setLayout(layout) {
  if (!LAYOUTS.includes(layout)) return;
  setPreference('layout', layout);
  store.set({ layout, page: 1 });
}
export const clearFilters = () => store.set(CLEAR_FILTERS);

/* Carga ----------------------------------------------------------------- */

export async function loadData() {
  let repository;
  try {
    repository = repo();
  } catch (err) {
    if (err instanceof NotConfiguredError) {
      store.set({ status: 'unconfigured', error: null, me: null, sprints: [], bugs: [] });
      return;
    }
    throw err;
  }

  store.set({ status: 'loading', error: null });
  try {
    const data = await repository.loadAll();
    store.set((s) => ({ status: 'ready', ...dataPatch(s, data) }));
  } catch (err) {
    store.set({ status: 'error', error: err.message, me: null });
  }
}

/** Estado derivado de una respuesta de `bootstrap` (corrige vistas que ya no existen). */
function dataPatch(s, { me, sprints, bugs, catalog }) {
  return {
    me: normalizeUser(me),
    catalog: normalizeCatalog(catalog),
    sprints: sortSprints(sprints),
    bugs: sortBugs(bugs),
    selected: isFixedView(s.selected) || sprints.some((sp) => sp.id === s.selected) ? s.selected : 'overview',
    teamSprint: s.teamSprint === '' || sprints.some((sp) => sp.id === s.teamSprint) ? s.teamSprint : null,
  };
}

const sameJson = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

let refreshing = false;

/**
 * Actualización silenciosa (sin pantalla de carga) con los cambios de los demás.
 * - Conserva las referencias de lo que no cambió: así solo se repinta lo necesario.
 * - Si mientras tanto hubo un cambio local (o hay una operación en curso), descarta
 *   la respuesta para no pisarlo con datos más viejos.
 * - Los errores se ignoran: se reintentará en la próxima vuelta.
 * @returns {Promise<boolean>} true si trajo cambios
 */
export async function refreshData() {
  const before = store.get();
  if (refreshing || before.status !== 'ready' || before.pendingIds.size) return false;
  refreshing = true;
  try {
    const data = await repo().loadAll();
    const now = store.get();
    if (now.status !== 'ready' || now.bugs !== before.bugs || now.sprints !== before.sprints || now.pendingIds.size) return false;

    const fresh = dataPatch(now, data);
    const patch = Object.fromEntries(Object.entries(fresh).filter(([key, value]) => !sameJson(value, now[key])));
    if (!Object.keys(patch).length) return false;
    store.set(patch);
    return true;
  } catch {
    return false;
  } finally {
    refreshing = false;
  }
}

/* Sprints --------------------------------------------------------------- */

export async function saveSprint(id, input) {
  if (id) {
    const updated = await repo().updateSprint(id, input);
    store.set((s) => ({ sprints: sortSprints(replaceById(s.sprints, updated)) }));
    toast('Sprint actualizado', { type: 'success' });
    return updated;
  }
  const created = await repo().createSprint(input);
  store.set((s) => ({ sprints: sortSprints([...s.sprints, created]) }));
  selectView(created.id);
  toast('Sprint creado', { type: 'success' });
  return created;
}

export async function removeSprint(id) {
  await repo().deleteSprint(id);
  store.set((s) => ({
    sprints: s.sprints.filter((sp) => sp.id !== id),
    bugs: s.bugs.filter((b) => b.sprintId !== id),
    selected: s.selected === id ? 'overview' : s.selected,
    teamSprint: s.teamSprint === id ? null : s.teamSprint,
  }));
  toast('Sprint eliminado', { type: 'success' });
}

/* Bugs ------------------------------------------------------------------ */

export async function saveBug(id, input) {
  if (id) {
    const updated = await repo().updateBug(id, input);
    store.set((s) => ({ bugs: replaceById(s.bugs, updated) }));
    toast('Bug actualizado', { type: 'success' });
    return updated;
  }
  const created = await repo().createBug(input);
  store.set((s) => ({ bugs: sortBugs([created, ...s.bugs]) }));
  toast('Bug reportado', { type: 'success' });
  return created;
}

export async function removeBug(id) {
  await repo().deleteBug(id);
  store.set((s) => ({ bugs: s.bugs.filter((b) => b.id !== id) }));
  toast('Bug eliminado', { type: 'success' });
}

/* Flujo de trabajo ------------------------------------------------------ */

/**
 * Cambia el estado de un bug (iniciar, enviar a QA, aprobar, rechazar, reabrir).
 * Devuelve el evento del historial creado. Si otro usuario ya lo había movido
 * (CONFLICT), recarga los datos para mostrar el estado real.
 */
export async function transitionBug(id, action, comment = '') {
  if (store.get().pendingIds.has(id)) return null;
  setPending(id, true);
  try {
    const { bug, entry } = await repo().transitionBug(id, action, comment);
    store.set((s) => ({ bugs: replaceById(s.bugs, bug) }));
    toast(TRANSITIONS[action]?.done ?? 'Estado actualizado', { type: 'success' });
    return entry;
  } catch (err) {
    if (err.code === 'CONFLICT') loadData();
    throw err;
  } finally {
    setPending(id, false);
  }
}

export async function commentBug(id, comment) {
  const { entry } = await repo().commentBug(id, comment);
  return entry;
}

export const loadHistory = (bugId) => repo().listHistory(bugId);
