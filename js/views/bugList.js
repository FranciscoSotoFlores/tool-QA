/** Sección de bugs del sprint: toolbar (búsqueda/filtro) y listado. */
import { h, icon, qs, qsa } from '../utils/dom.js';
import { formatDateTime, formatTimestampDate } from '../utils/format.js';
import { toPlainText } from '../utils/richText.js';
import {
  getAssigneeOptions, getScopeBugs, getSelectedSprint, getVisibleBugs, hasActiveFilters, UNASSIGNED,
} from '../core/selectors.js';
import { categoryBadge, severityBadge, statusBadge } from '../ui/badges.js';
import { getCategoryLabel } from '../domain/models.js';

const EXCERPT_LENGTH = 180;

function bugCard(bug, busy, catalog) {
  const excerpt = toPlainText(bug.description);
  return h('li', { class: 'bug-card', dataset: { resolved: String(bug.resolved) } },
    h('button', {
      class: 'check-toggle', type: 'button', role: 'checkbox',
      'aria-checked': String(bug.resolved),
      'aria-label': bug.resolved ? `Reabrir "${bug.title}"` : `Marcar "${bug.title}" como resuelto`,
      title: bug.resolved ? 'Marcar como pendiente' : 'Marcar como resuelto',
      'data-action': 'toggle-bug', 'data-id': bug.id,
      disabled: busy,
    }, icon('check')),
    h('div', { class: 'bug-card__main' },
      h('button', { class: 'bug-card__title', type: 'button', 'data-action': 'open-bug', 'data-id': bug.id }, bug.title),
      excerpt && h('p', { class: 'bug-card__excerpt' },
        excerpt.length > EXCERPT_LENGTH ? `${excerpt.slice(0, EXCERPT_LENGTH)}…` : excerpt),
      h('div', { class: 'bug-card__meta' },
        statusBadge(bug.resolved),
        severityBadge(bug.severity),
        categoryBadge(getCategoryLabel(catalog, bug.category)),
        h('span', { class: 'meta-item', title: 'Asignado a' }, icon('user'), bug.assignee || 'Sin asignar'),
        h('span', { class: 'meta-item', title: formatDateTime(bug.createdAt) }, icon('calendar'), `Reportado ${formatTimestampDate(bug.createdAt)}`),
        bug.resolved && bug.resolvedAt && h('span', { class: 'meta-item', title: formatDateTime(bug.resolvedAt) }, icon('check'), `Resuelto ${formatTimestampDate(bug.resolvedAt)}`),
        bug.images?.length > 0 && h('span', { class: 'meta-item' }, icon('image'), bug.images.length),
      ),
    ),
    h('div', { class: 'bug-card__actions' },
      h('button', { class: 'btn btn--ghost btn--icon btn--sm', type: 'button', 'aria-label': `Ver detalle de "${bug.title}"`, title: 'Ver detalle', 'data-action': 'open-bug', 'data-id': bug.id }, icon('eye')),
      h('button', { class: 'btn btn--ghost btn--icon btn--sm', type: 'button', 'aria-label': `Editar "${bug.title}"`, title: 'Editar', 'data-action': 'edit-bug', 'data-id': bug.id }, icon('edit')),
      h('button', { class: 'btn btn--danger-ghost btn--icon btn--sm', type: 'button', 'aria-label': `Eliminar "${bug.title}"`, title: 'Eliminar', 'data-action': 'delete-bug', 'data-id': bug.id }, icon('trash')),
    ),
  );
}

function emptyList(state) {
  const hasAny = getScopeBugs(state).length > 0;
  return h('li', { class: 'card empty-state' },
    h('div', { class: 'empty-state__icon' }, icon(hasAny ? 'search' : 'bug')),
    h('h3', { class: 'empty-state__title' }, hasAny ? 'Sin resultados' : 'Sin bugs en este sprint'),
    h('p', {}, hasAny ? 'Prueba con otro término de búsqueda o filtro.' : '¡Buen trabajo! O aún no se ha reportado nada.'),
    !hasAny && h('button', { class: 'btn btn--primary', type: 'button', 'data-action': 'new-bug' }, icon('plus'), 'Reportar bug'),
  );
}

/**
 * Rellena un <select> de filtro solo si cambian sus opciones (no se pierde el
 * foco ni se cierra el desplegable en cada render) y sincroniza su valor.
 */
function syncFilterSelect(select, options, value) {
  const key = JSON.stringify(options);
  if (select.dataset.optionsKey !== key) {
    select.replaceChildren(...options.map((o) => h('option', { value: o.value }, o.label)));
    select.dataset.optionsKey = key;
  }
  // Si el valor ya no existe entre las opciones, vuelve a "todos"
  select.value = options.some((o) => o.value === value) ? value : '';
  select.classList.toggle('is-active', Boolean(select.value));
}

function renderFilters(state) {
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

  const bugs = getVisibleBugs(state);
  const total = getScopeBugs(state).length;
  qs('#bugs-title').textContent = bugs.length === total ? `Bugs (${total})` : `Bugs (${bugs.length} de ${total})`;

  qs('#bug-list').replaceChildren(...(bugs.length
    ? bugs.map((bug) => bugCard(bug, state.pendingIds.has(bug.id), state.catalog))
    : [emptyList(state)]));
}
