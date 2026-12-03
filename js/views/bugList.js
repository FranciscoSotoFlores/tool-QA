/** Sección de bugs del sprint: toolbar (búsqueda/filtros) y bugs en lista paginada o tablero. */
import { h, icon, qs, qsa } from '../utils/dom.js';
import {
  DEFAULT_STATUS_FILTER, getAssigneeOptions, getInboxBugs, getScopeBugs, getSelectedSprint, getVisibleBugs, hasActiveFilters, OPEN_STATUSES, UNASSIGNED,
} from '../core/selectors.js';
import { pagination } from '../ui/pagination.js';
import { STATUSES } from '../domain/models.js';
import { bugCard } from './bugCard.js';
import { renderBoard } from './bugBoard.js';

export const PAGE_SIZE = 10;

function emptyList(state) {
  if (state.filter === 'mine' && !hasOtherFilters(state)) {
    return h('li', { class: 'card empty-state' },
      h('div', { class: 'empty-state__icon' }, icon('inbox')),
      h('h3', { class: 'empty-state__title' }, 'Tu bandeja está vacía'),
      h('p', {}, state.me?.role === 'qa'
        ? 'No hay correcciones esperando verificación en este sprint.'
        : 'No tienes bugs pendientes ni en progreso en este sprint.'),
    );
  }
  const hasAny = getScopeBugs(state).length > 0;
  if (hasAny && state.filter === 'all' && !hasActiveFilters(state)) {
    return h('li', { class: 'card empty-state' },
      h('div', { class: 'empty-state__icon' }, icon('check')),
      h('h3', { class: 'empty-state__title' }, 'No hay bugs pendientes'),
      h('p', {}, 'Todos los bugs de este sprint están en progreso, por verificar o resueltos.'),
      h('button', { class: 'btn btn--secondary', type: 'button', 'data-action': 'show-all-statuses' }, 'Ver todos los estados'),
    );
  }
  return h('li', { class: 'card empty-state' },
    h('div', { class: 'empty-state__icon' }, icon(hasAny ? 'search' : 'bug')),
    h('h3', { class: 'empty-state__title' }, hasAny ? 'Sin resultados' : 'Sin bugs en este sprint'),
    h('p', {}, hasAny ? 'Prueba con otro término de búsqueda o filtro.' : '¡Buen trabajo! O aún no se ha reportado nada.'),
    !hasAny && h('button', { class: 'btn btn--primary qa-only', type: 'button', 'data-action': 'new-bug' }, icon('plus'), 'Reportar bug'),
  );
}

const hasOtherFilters = (state) =>
  Boolean(state.statusFilter || state.query.trim() || state.assigneeFilter || state.categoryFilter);

/**
 * Rellena un <select> de filtro solo si cambian sus opciones (no se pierde el
 * foco ni se cierra el desplegable en cada render) y sincroniza su valor.
 */
function syncFilterSelect(select, options, value, defaultValue = '') {
  const key = JSON.stringify(options);
  if (select.dataset.optionsKey !== key) {
    select.replaceChildren(...options.map((o) => h('option', { value: o.value }, o.label)));
    select.dataset.optionsKey = key;
  }
  // Si el valor ya no existe entre las opciones, vuelve a "todos"
  select.value = options.some((o) => o.value === value) ? value : '';
  select.classList.toggle('is-active', select.value !== defaultValue);
}

function renderFilters(state, isBoard) {
  // En el tablero las columnas ya son los estados: el filtro de estado no aplica
  qs('#filter-status').closest('.filter-select').hidden = isBoard;
  syncFilterSelect(qs('#filter-status'), [
    { value: '', label: 'Todos los estados' },
    { value: OPEN_STATUSES, label: 'Abiertos (sin resolver)' },
    ...STATUSES.map((st) => ({ value: st.value, label: st.label })),
  ], state.statusFilter, DEFAULT_STATUS_FILTER);

  syncFilterSelect(qs('#filter-assignee'), [
    { value: '', label: 'Todos los desarrolladores' },
    { value: UNASSIGNED, label: 'Sin asignar' },
    ...getAssigneeOptions(state).map((name) => ({ value: name, label: name })),
  ], state.assigneeFilter);

  syncFilterSelect(qs('#filter-category'), [
    { value: '', label: 'Todas las categorías' },
    ...state.catalog.categories,
  ], state.categoryFilter);

  qs('#clear-filters').hidden = !hasActiveFilters(state, { ignoreStatus: isBoard });
}

/** Controles persistentes (no se recrean para no perder el foco). */
function syncControls(state, isBoard) {
  const search = qs('#search');
  if (search.value !== state.query) search.value = state.query;
  for (const btn of qsa('#filter [data-filter]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.filter === state.filter));
  }
  for (const btn of qsa('#layout-toggle [data-layout]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.layout === state.layout));
  }
  renderFilters(state, isBoard);
  const inbox = getInboxBugs(state).length;
  const inboxCount = qs('#inbox-count');
  inboxCount.textContent = inbox;
  inboxCount.hidden = !inbox;
}

/** Lista paginada. Devuelve cuántos bugs pasan los filtros. */
function renderList(state) {
  const bugs = getVisibleBugs(state);
  // Si la página quedó fuera de rango (p. ej. tras resolver o borrar bugs), se muestra la última
  const pageCount = Math.max(1, Math.ceil(bugs.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, state.page), pageCount);
  const start = (page - 1) * PAGE_SIZE;
  const pageBugs = bugs.slice(start, start + PAGE_SIZE);

  qs('#bug-list').replaceChildren(...(bugs.length
    ? pageBugs.map((bug) => bugCard(bug, state))
    : [emptyList(state)]));

  const footer = qs('#bug-pagination');
  footer.hidden = pageCount < 2;
  footer.replaceChildren(...(pageCount < 2 ? [] : [
    h('p', { class: 'pagination__summary' },
      `Mostrando ${start + 1}–${start + pageBugs.length} de ${bugs.length}`),
    pagination({ page, pageCount, label: 'Páginas de bugs' }),
  ]));
  return bugs.length;
}

export function renderBugList(state) {
  const section = qs('#bugs-section');
  const sprint = getSelectedSprint(state);
  if (state.status !== 'ready' || !sprint) {
    section.hidden = true;
    return;
  }
  section.hidden = false;

  const isBoard = state.layout === 'board';
  syncControls(state, isBoard);

  const list = qs('#bug-list');
  const board = qs('#bug-board');
  list.hidden = isBoard;
  board.hidden = !isBoard;
  let shown;
  if (isBoard) {
    list.replaceChildren();
    qs('#bug-pagination').hidden = true;
    shown = renderBoard(board, state);
  } else {
    board.replaceChildren();
    shown = renderList(state);
  }

  const total = getScopeBugs(state).length;
  qs('#bugs-title').textContent = shown === total ? `Bugs (${total})` : `Bugs (${shown} de ${total})`;
}
