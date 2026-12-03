/** Tablero Kanban: una columna por estado del flujo. */
import { h, icon } from '../utils/dom.js';
import { getBoardColumns } from '../core/selectors.js';
import { boardCard } from './bugCard.js';

function column({ status, bugs }, state) {
  const titleId = `board-col-${status.value}`;
  return h('section', { class: 'board-col', dataset: { status: status.value }, 'aria-labelledby': titleId },
    h('header', { class: 'board-col__head' },
      h('span', { class: `kpi-dot kpi-dot--${status.value}`, 'aria-hidden': 'true' }),
      h('h3', { class: 'board-col__title', id: titleId }, status.label),
      h('span', { class: 'board-col__count', 'aria-label': `${bugs.length} bugs` }, bugs.length),
    ),
    bugs.length
      ? h('ul', { class: 'board-col__list' }, bugs.map((bug) => boardCard(bug, state)))
      : h('p', { class: 'board-col__empty' }, icon(status.icon), 'Sin bugs'),
  );
}

/** Pinta el tablero en `container`. Devuelve el total de bugs mostrados. */
export function renderBoard(container, state) {
  const columns = getBoardColumns(state);
  container.replaceChildren(...columns.map((col) => column(col, state)));
  return columns.reduce((sum, col) => sum + col.bugs.length, 0);
}
