/** Sección de bugs del sprint: toolbar (búsqueda/filtro) y listado. */
import { h, icon, qs, qsa } from '../utils/dom.js';
import { formatDateTime, formatTimestampDate } from '../utils/format.js';
import { toPlainText } from '../utils/richText.js';
import {
  DEFAULT_STATUS_FILTER, getAssigneeOptions, getInboxBugs, getScopeBugs, getSelectedSprint, getVisibleBugs, hasActiveFilters, OPEN_STATUSES, UNASSIGNED,
} from '../core/selectors.js';
import { categoryBadge, severityBadge, statusBadge } from '../ui/badges.js';
import { pagination } from '../ui/pagination.js';
import { bugStatus, getAvailableTransitions, getCategoryLabel, isInInbox, STATUSES } from '../domain/models.js';

const EXCERPT_LENGTH = 180;
export const PAGE_SIZE = 10;

/** Acción principal visible en la tarjeta para el usuario actual (si la hay). */
function quickAction(bug, me, busy) {
  const transitions = getAvailableTransitions(bug, me);
  if (me?.role === 'dev') {
    const t = transitions.find((x) => x.key === 'start') ?? transitions.find((x) => x.key === 'submit');
    return t && h('button', {
      class: `btn btn--secondary btn--sm${busy ? ' is-loading' : ''}`, type: 'button', disabled: busy,
      'data-action': 'transition', 'data-id': bug.id, 'data-transition': t.key,
    }, icon(t.icon), t.label);
  }
  if (me?.role === 'qa' && bugStatus(bug) === 'in_review') {
    return h('button', { class: 'btn btn--secondary btn--sm', type: 'button', 'data-action': 'open-bug', 'data-id': bug.id },
      icon('eye'), 'Verificar');
  }
  return null;
}

function bugCard(bug, state) {
  const excerpt = toPlainText(bug.description);
  const status = bugStatus(bug);
  const busy = state.pendingIds.has(bug.id);
  const action = quickAction(bug, state.me, busy);
  return h('li', { class: 'bug-card', dataset: { status, inbox: String(isInInbox(bug, state.me)) } },
    h('div', { class: 'bug-card__main' },
      h('button', { class: 'bug-card__title', type: 'button', 'data-action': 'open-bug', 'data-id': bug.id }, bug.title),
      excerpt && h('p', { class: 'bug-card__excerpt' },
        excerpt.length > EXCERPT_LENGTH ? `${excerpt.slice(0, EXCERPT_LENGTH)}…` : excerpt),
      h('div', { class: 'bug-card__meta' },
        statusBadge(status),
        severityBadge(bug.severity),
        categoryBadge(getCategoryLabel(state.catalog, bug.category)),
        h('span', { class: 'meta-item', title: 'Asignado a' }, icon('user'), bug.assignee || 'Sin asignar'),
        h('span', { class: 'meta-item', title: formatDateTime(bug.createdAt) }, icon('calendar'), `Reportado ${formatTimestampDate(bug.createdAt)}`),
        status === 'resolved' && bug.resolvedAt && h('span', { class: 'meta-item', title: formatDateTime(bug.resolvedAt) }, icon('check'), `Resuelto ${formatTimestampDate(bug.resolvedAt)}`),
        bug.reopenCount > 0 && h('span', { class: 'meta-item meta-item--danger', title: 'Veces que QA lo devolvió' }, icon('refresh'), `Reabierto ×${bug.reopenCount}`),
        bug.images?.length > 0 && h('span', { class: 'meta-item' }, icon('image'), bug.images.length),
      ),
      action && h('div', { class: 'bug-card__quick' }, action),
    ),
    h('div', { class: 'bug-card__actions' },
      h('button', { class: 'btn btn--ghost btn--icon btn--sm', type: 'button', 'aria-label': `Ver detalle de "${bug.title}"`, title: 'Ver detalle', 'data-action': 'open-bug', 'data-id': bug.id }, icon('eye')),
      h('button', { class: 'btn btn--ghost btn--icon btn--sm qa-only', type: 'button', 'aria-label': `Editar "${bug.title}"`, title: 'Editar', 'data-action': 'edit-bug', 'data-id': bug.id }, icon('edit')),
      h('button', { class: 'btn btn--danger-ghost btn--icon btn--sm qa-only', type: 'button', 'aria-label': `Eliminar "${bug.title}"`, title: 'Eliminar', 'data-action': 'delete-bug', 'data-id': bug.id }, icon('trash')),
    ),
  );
}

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

function renderFilters(state) {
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

  qs('#clear-filters').hidden = !hasActiveFilters(state);
}

export function renderBugList(state) {
  const section = qs('#bugs-section');
  const sprint = getSelectedSprint(state);
  if (state.status !== 'ready' || !sprint) {
    section.hidden = true;
    return;
  }
  section.hidden = false;

  // Sincroniza controles persistentes (no se recrean para no perder el foco)
  const search = qs('#search');
  if (search.value !== state.query) search.value = state.query;
  for (const btn of qsa('#filter [data-filter]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.filter === state.filter));
  }

  renderFilters(state);
  const inbox = getInboxBugs(state).length;
  const inboxCount = qs('#inbox-count');
  inboxCount.textContent = inbox;
  inboxCount.hidden = !inbox;

  const bugs = getVisibleBugs(state);
  const total = getScopeBugs(state).length;
  qs('#bugs-title').textContent = bugs.length === total ? `Bugs (${total})` : `Bugs (${bugs.length} de ${total})`;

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
}
