/** Selectores puros: derivan datos del estado sin modificarlo. */
import { computeStats } from '../domain/models.js';

const normalize = (text) => String(text).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();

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

export function getVisibleBugs(state) {
  const query = normalize(state.query);
  return getScopeBugs(state).filter((bug) => {
    if (state.filter === 'pending' && bug.resolved) return false;
    if (state.filter === 'resolved' && !bug.resolved) return false;
    return !query || normalize(`${bug.title} ${bug.description} ${bug.assignee ?? ''}`).includes(query);
  });
}

export const getScopeStats = (state) => computeStats(getScopeBugs(state));

/** Totales por sprint (para la vista general). */
export function getStatsBySprint(state) {
  return state.sprints.map((sprint) => ({ sprint, stats: computeStats(getBugsBySprint(state, sprint.id)) }));
}
