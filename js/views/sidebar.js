/** Lista de sprints en la barra lateral. */
import { h, qs } from '../utils/dom.js';
import { formatShortDate } from '../utils/format.js';
import { computeStats, getSprintStatus, SPRINT_STATUS } from '../domain/models.js';
import { getBugsBySprint } from '../core/selectors.js';

export const sprintHref = (id) => `#sprint/${encodeURIComponent(id)}`;

export function renderSidebar(state) {
  const list = qs('#sprint-list');
  const overview = qs('.nav-item[data-view="overview"]');
  if (state.selected === 'overview') overview.setAttribute('aria-current', 'page');
  else overview.removeAttribute('aria-current');

  if (state.status === 'loading' && !state.sprints.length) {
    list.replaceChildren(...[1, 2, 3].map(() => h('li', { class: 'sprint-item' }, h('div', { class: 'skeleton', style: 'height:2.25rem' }))));
    return;
  }
  if (state.status === 'unconfigured' || state.status === 'error') {
    list.replaceChildren(h('li', { class: 'sidebar__empty' }, 'Sin conexión con Google Sheets.'));
    return;
  }
  if (!state.sprints.length) {
    list.replaceChildren(h('li', { class: 'sidebar__empty' }, 'Aún no hay sprints.'));
    return;
  }

  list.replaceChildren(...state.sprints.map((sprint) => {
    const stats = computeStats(getBugsBySprint(state, sprint.id));
    const status = getSprintStatus(sprint);
    const current = state.selected === sprint.id;
    return h('li', {},
      h('a', { class: 'sprint-item', href: sprintHref(sprint.id), 'aria-current': current ? 'page' : null },
        h('span', { class: 'sprint-item__top' },
          h('span', { class: `status-dot status-dot--${status}`, title: SPRINT_STATUS[status].label }),
          h('span', { class: 'sprint-item__name' }, sprint.name),
          h('span', { class: 'sprint-item__count', title: 'Resueltos / total' }, `${stats.resolved}/${stats.total}`),
        ),
        h('span', { class: 'sprint-item__dates' }, `${formatShortDate(sprint.startDate)} – ${formatShortDate(sprint.endDate)}`),
        stats.total > 0 && h('span', { class: 'progress', 'aria-hidden': 'true' },
          h('span', { class: 'progress__bar', style: `width:${Math.round(stats.rate * 100)}%` })),
      ),
    );
  }));
}
