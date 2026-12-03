/** Store mínimo inmutable con suscripción (patrón observer). */
export function createStore(initialState) {
  let state = initialState;
  const listeners = new Set();

  return {
    get: () => state,
    set(patch) {
      const next = typeof patch === 'function' ? patch(state) : patch;
      state = { ...state, ...next };
      listeners.forEach((listener) => listener(state));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const store = createStore({
  status: 'idle',      // idle | unconfigured | loading | ready | error
  error: null,
  sprints: [],
  bugs: [],
  me: null,             // usuario autenticado { id, name, role: 'qa'|'dev', legacy }
  catalog: { developers: [], qa: [], categories: [] }, // del backend
  selected: 'overview', // 'overview' | 'team' | sprintId
  filter: 'all',        // all | mine (Mi bandeja)
  statusFilter: 'pending', // por defecto | '' = todos | 'open' | in_progress | in_review | resolved
  query: '',
  assigneeFilter: '',   // '' = todos | UNASSIGNED | nombre del dev
  categoryFilter: '',   // '' = todas | valor de categoría
  page: 1,              // página de la lista de bugs (10 por página)
  layout: 'list',       // list | board (tablero Kanban); se recuerda en el navegador
  teamSprint: null,     // vista Equipo: null = por defecto (sprint activo) | '' = todos los sprints | sprintId
  pendingIds: new Set(), // bugs con una operación en curso
});
