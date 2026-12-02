/**
 * Acciones: orquestan repositorio + store + notificaciones.
 * Las vistas solo llaman a estas funciones; nunca hablan con el repositorio.
 */
import { store } from './store.js';
import { getSprintById } from './selectors.js';
import { getRepository, NotConfiguredError } from '../services/repository.js';
import { normalizeCatalog, sortBugs, sortSprints } from '../domain/models.js';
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
  const valid = view === 'overview' || state.status !== 'ready' || getSprintById(state, view);
  store.set({ selected: valid ? view : 'overview', ...CLEAR_FILTERS });
}

const CLEAR_FILTERS = Object.freeze({ query: '', filter: 'all', assigneeFilter: '', categoryFilter: '' });

export const setFilter = (filter) => store.set({ filter });
export const setQuery = (query) => store.set({ query });
export const setAssigneeFilter = (assigneeFilter) => store.set({ assigneeFilter });
export const setCategoryFilter = (categoryFilter) => store.set({ categoryFilter });
export const clearFilters = () => store.set(CLEAR_FILTERS);

/* Carga ----------------------------------------------------------------- */

export async function loadData() {
  let repository;
  try {
    repository = repo();
  } catch (err) {
    if (err instanceof NotConfiguredError) {
      store.set({ status: 'unconfigured', error: null, sprints: [], bugs: [] });
      return;
    }
    throw err;
  }

  store.set({ status: 'loading', error: null });
  try {
    const { sprints, bugs, catalog } = await repository.loadAll();
    store.set((s) => ({
      status: 'ready',
      catalog: normalizeCatalog(catalog),
      sprints: sortSprints(sprints),
      bugs: sortBugs(bugs),
      selected: s.selected === 'overview' || sprints.some((sp) => sp.id === s.selected) ? s.selected : 'overview',
    }));
  } catch (err) {
    store.set({ status: 'error', error: err.message });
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

/** Cambio optimista de estado con reversión si falla. */
export async function toggleBugResolved(id) {
  const state = store.get();
  const original = state.bugs.find((b) => b.id === id);
  if (!original || state.pendingIds.has(id)) return;

  const resolved = !original.resolved;
  setPending(id, true);
  store.set((s) => ({
    bugs: replaceById(s.bugs, { ...original, resolved, resolvedAt: resolved ? new Date().toISOString() : '' }),
  }));

  try {
    const updated = await repo().updateBug(id, { resolved });
    store.set((s) => ({ bugs: replaceById(s.bugs, updated) }));
    toast(resolved ? 'Marcado como resuelto' : 'Marcado como pendiente', { type: 'success' });
  } catch (err) {
    store.set((s) => ({ bugs: replaceById(s.bugs, original) }));
    toast(err.message, { type: 'error' });
  } finally {
    setPending(id, false);
  }
}
