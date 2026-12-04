/** Selectores puros: derivan datos del estado sin modificarlo. */
import { bugStatus, computeStats, getSprintStatus, isInInbox, sortBugs, STATUSES } from '../domain/models.js';

const normalize = (text) => String(text).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();

/** Valor del filtro de desarrollador para "Sin asignar". */
export const UNASSIGNED = '__unassigned__';
/** Valor del filtro de estado para "todos menos resueltos". */
export const OPEN_STATUSES = 'open';
/** Estado con el que se abre la lista de cada sprint. */
export const DEFAULT_STATUS_FILTER = 'pending';

export const getSprintById = (state, id) => state.sprints.find((s) => s.id === id) ?? null;
export const getBugById = (state, id) => state.bugs.find((b) => b.id === id) ?? null;

/** Vistas fijas (no son sprints). */
export const OVERVIEW_VIEW = 'overview';
export const TEAM_VIEW = 'team';
export const isFixedView = (view) => view === OVERVIEW_VIEW || view === TEAM_VIEW;

export const getSelectedSprint = (state) =>
  isFixedView(state.selected) ? null : getSprintById(state, state.selected);

export const getBugsBySprint = (state, sprintId) => state.bugs.filter((b) => b.sprintId === sprintId);

/** Bugs del ámbito actual: un sprint o todos (resumen general). */
export function getScopeBugs(state) {
  const sprint = getSelectedSprint(state);
  return sprint ? getBugsBySprint(state, sprint.id) : state.bugs;
}

/**
 * Bugs visibles, ya filtrados y ordenados (estado → severidad → recientes).
 * `ignoreStatus`: el tablero no usa el filtro de estado (sus columnas ya son los estados).
 */
export function getVisibleBugs(state, { ignoreStatus = false } = {}) {
  const query = normalize(state.query);
  return sortBugs(getScopeBugs(state).filter((bug) => {
    if (state.filter === 'mine' && !isInInbox(bug, state.me)) return false;
    if (!ignoreStatus && !matchesStatus(bug, state.statusFilter)) return false;
    if (!matchesAssignee(bug, state.assigneeFilter)) return false;
    if (state.categoryFilter && bug.category !== state.categoryFilter) return false;
    return !query || normalize(`${bug.title} ${bug.description} ${bug.assignee ?? ''}`).includes(query);
  }));
}

/** Columnas del tablero: los bugs visibles agrupados por estado, en orden del flujo. */
export function getBoardColumns(state) {
  const groups = Object.fromEntries(STATUSES.map((st) => [st.value, []]));
  for (const bug of getVisibleBugs(state, { ignoreStatus: true })) groups[bugStatus(bug)].push(bug);
  return STATUSES.map((status) => ({ status, bugs: groups[status.value] }));
}

function matchesStatus(bug, filter) {
  if (!filter) return true;
  const status = bugStatus(bug);
  return filter === OPEN_STATUSES ? status !== 'resolved' : status === filter;
}

/** Bugs que esperan una acción del usuario actual. */
export const getInboxBugs = (state, bugs = getScopeBugs(state)) => bugs.filter((bug) => isInInbox(bug, state.me));

export const isQa = (state) => state.me?.role === 'qa';

function matchesAssignee(bug, filter) {
  if (!filter) return true;
  if (filter === UNASSIGNED) return !bug.assignee;
  return bug.assignee === filter;
}

/** ¿Hay algún filtro aplicado a la lista? */
export const hasActiveFilters = (state, { ignoreStatus = false } = {}) =>
  state.filter !== 'all'
  || (!ignoreStatus && state.statusFilter !== DEFAULT_STATUS_FILTER)
  || Boolean(state.query.trim()) || Boolean(state.assigneeFilter) || Boolean(state.categoryFilter);

/**
 * Desarrolladores para el filtro: los del catálogo + los que aparezcan en bugs
 * del ámbito actual aunque ya no estén en la lista (devs retirados).
 */
export function getAssigneeOptions(state) {
  const names = [...state.catalog.developers];
  for (const bug of getScopeBugs(state)) {
    if (bug.assignee && !names.includes(bug.assignee)) names.push(bug.assignee);
  }
  return names;
}

export const getScopeStats = (state) => computeStats(getScopeBugs(state));

/** Totales por sprint (para la vista general). */
export function getStatsBySprint(state) {
  return state.sprints.map((sprint) => ({ sprint, stats: computeStats(getBugsBySprint(state, sprint.id)) }));
}

/** Sprint activo hoy (el más reciente si hay varios), o null. */
export const getActiveSprint = (state) => state.sprints.find((s) => getSprintStatus(s) === 'active') ?? null;

/**
 * Sprint de la vista Equipo: el elegido en el selector o, por defecto, el activo.
 * '' = todos los sprints (también si no hay ninguno activo).
 */
export function getTeamSprintId(state) {
  if (state.teamSprint != null) return state.teamSprint;
  return getActiveSprint(state)?.id ?? '';
}

/** Bugs que abarca la vista Equipo: los del sprint elegido o todos. */
function getTeamScopeBugs(state) {
  const sprintId = getTeamSprintId(state);
  return sprintId ? getBugsBySprint(state, sprintId) : state.bugs;
}

/**
 * Vista Equipo: bugs asignados a cada desarrollador, por estado.
 * Incluye a los devs activos (aunque no tengan bugs) y a quien tenga bugs
 * asignados aunque ya no esté activo. Orden: más bugs abiertos primero.
 */
export function getTeamStats(state) {
  const bugs = getTeamScopeBugs(state);
  const active = state.catalog.developers;
  const names = [...active];
  for (const bug of bugs) {
    if (bug.assignee && !names.includes(bug.assignee)) names.push(bug.assignee);
  }
  const rows = names
    .map((name) => ({ name, active: active.includes(name), stats: computeStats(bugs.filter((b) => b.assignee === name)) }))
    .sort((a, b) => b.stats.open - a.stats.open || b.stats.total - a.stats.total || a.name.localeCompare(b.name, 'es'));
  // "Sin asignar" = abiertos sin dev (los resueltos ya no requieren asignación)
  const unassigned = bugs.filter((b) => !b.assignee && bugStatus(b) !== 'resolved').length;
  return { rows, unassigned, assigned: bugs.filter((b) => b.assignee).length };
}

/** Nombre con el que el backend registra los bugs creados con el token compartido antiguo. */
const LEGACY_REPORTER = 'Token compartido';

/**
 * Vista Equipo, QA: lo que reportó cada persona de QA y lo que le toca atender.
 * Los bugs sin autor (creados antes de los usuarios) o con el token compartido se
 * atribuyen al QA si hay uno solo; si hubiera varios, no se pueden atribuir.
 */
export function getQaStats(state) {
  const bugs = getTeamScopeBugs(state);
  const active = state.catalog.qa;
  const fallback = active.length === 1 ? active[0] : null;
  const reporterOf = (bug) => (!bug.reportedBy || bug.reportedBy === LEGACY_REPORTER ? fallback : bug.reportedBy);

  const byReporter = new Map(active.map((name) => [name, []]));
  for (const bug of bugs) {
    const name = reporterOf(bug);
    if (!name) continue;
    if (!byReporter.has(name)) byReporter.set(name, []);
    byReporter.get(name).push(bug);
  }

  return [...byReporter].map(([name, reported]) => {
    const open = reported.filter((b) => bugStatus(b) !== 'resolved');
    return {
      name,
      active: active.includes(name),
      stats: computeStats(reported),
      unassigned: open.filter((b) => !b.assignee).length,
      criticalOpen: open.filter((b) => b.severity === 'critical').length,
    };
  }).sort((a, b) => b.stats.total - a.stats.total || a.name.localeCompare(b.name, 'es'));
}
