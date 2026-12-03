/** Tarjetas de bug compartidas por la lista y el tablero (Kanban). */
import { h, icon } from '../utils/dom.js';
import { formatDateTime, formatTimestampDate } from '../utils/format.js';
import { toPlainText } from '../utils/richText.js';
import { categoryBadge, severityBadge, statusBadge } from '../ui/badges.js';
import { bugStatus, getAvailableTransitions, getCategoryLabel, isInInbox } from '../domain/models.js';

const EXCERPT_LENGTH = 180;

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

const reopenedMeta = (bug) => bug.reopenCount > 0
  && h('span', { class: 'meta-item meta-item--danger', title: 'Veces que QA lo devolvió' }, icon('refresh'), `Reabierto ×${bug.reopenCount}`);

const imagesMeta = (bug) => bug.images?.length > 0
  && h('span', { class: 'meta-item', title: 'Evidencias' }, icon('image'), bug.images.length);

/** Tarjeta completa de la vista de lista. */
export function bugCard(bug, state) {
  const excerpt = toPlainText(bug.description);
  const status = bugStatus(bug);
  const action = quickAction(bug, state.me, state.pendingIds.has(bug.id));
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
        reopenedMeta(bug),
        imagesMeta(bug),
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

/** Tarjeta compacta del tablero: la columna ya indica el estado. */
export function boardCard(bug, state) {
  const action = quickAction(bug, state.me, state.pendingIds.has(bug.id));
  return h('li', { class: 'board-card', dataset: { inbox: String(isInInbox(bug, state.me)) } },
    h('button', { class: 'board-card__title', type: 'button', 'data-action': 'open-bug', 'data-id': bug.id }, bug.title),
    h('div', { class: 'board-card__meta' },
      severityBadge(bug.severity),
      h('span', { class: 'meta-item', title: 'Asignado a' }, icon('user'), bug.assignee || 'Sin asignar'),
      reopenedMeta(bug),
      imagesMeta(bug),
    ),
    action && h('div', { class: 'board-card__quick' }, action),
  );
}
