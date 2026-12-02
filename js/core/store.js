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
  status: 'idle',      // idle | loading | ready | error
  error: null,
  mode: 'local',       // local | remote
  sprints: [],
  bugs: [],
  selected: 'overview', // 'overview' | sprintId
  filter: 'all',        // all | pending | resolved
  query: '',
  pendingIds: new Set(), // bugs con una operación en curso
});
