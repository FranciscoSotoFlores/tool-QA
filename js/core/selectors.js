/** Selectores puros: derivan datos del estado sin modificarlo. */
import { bugStatus, computeStats, isInInbox, sortBugs } from '../domain/models.js';

const normalize = (text) => String(text).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();

/** Valor del filtro de desarrollador para "Sin asignar". */
export const UNASSIGNED = '__unassigned__';
/** Valor del filtro de estado para "todos menos resueltos". */
export const OPEN_STATUSES = 'open';
/** Estado con el que se abre la lista de cada sprint. */
export const DEFAULT_STATUS_FILTER = 'pending';

export const getSprintById = (state, id) => state.sprints.find((s) => s.id === id) ?? null;
export const getBugById = (state, id) => state.bugs.find((b) => b.id === id) ?? null;

export const getSelectedSprint = (state) =>
  state.selected === 'overview' ? null : getSprintById(state, state.selected);

export const getBugsBySprint = (state, sprintId) => state.bugs.filter((b) => b.sprintId === sprintId);

/** Bugs del ámbito actual: un sprint o todos (resumen general). */
export function getScopeBugs(state) {
  const sprint = getSelectedSprint(state);
  return sprint ? getBugsBySprint(state, sprint.id) : state.bugs;
}

/** Bugs de la lista, ya filtrados y ordenados por severidad (se reordena si se edita la severidad). */
export function getVisibleBugs(state) {
  const query = normalize(state.query);
  return sortBugs(getScopeBugs(state).filter((bug) => {
    if (state.filter === 'mine' && !isInInbox(bug, state.me)) return false;
    if (!matchesStatus(bug, state.statusFilter)) return false;
    if (!matchesAssignee(bug, state.assigneeFilter)) return false;
    if (state.categoryFilter && bug.category !== state.categoryFilter) return false;
    return !query || normalize(`${bug.title} ${bug.description} ${bug.assignee ?? ''}`).includes(query);
  }));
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
export const hasActiveFilters = (state) =>
  state.filter !== 'all' || state.statusFilter !== DEFAULT_STATUS_FILTER || Boolean(state.query.trim()) || Boolean(state.assigneeFilter) || Boolean(state.categoryFilter);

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
