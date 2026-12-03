/** Vista Equipo: cuántos bugs tiene asignados cada desarrollador y en qué estado. */
import { h, icon, qs } from '../utils/dom.js';
import { formatPercent, pluralize } from '../utils/format.js';
import { STATUSES } from '../domain/models.js';
import { getActiveSprint, getTeamSprintId, getTeamStats, TEAM_VIEW } from '../core/selectors.js';
import { bindTooltip, tooltipContent } from '../charts/tooltip.js';
import { dataTable } from '../charts/legend.js';

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

/** Barra apilada por estado (orden fijo del flujo: el color sigue al estado). */
function statusBar(row) {
  const { stats } = row;
  const label = STATUSES.map((st) => `${stats.byStatus[st.value]} ${st.label.toLowerCase()}`).join(', ');
  const bar = h('div', { class: 'stack-bar', role: 'img', 'aria-label': `${row.name}: ${label}` },
    stats.total
      ? STATUSES.filter((st) => stats.byStatus[st.value] > 0).map((st) => h('span', {
        class: 'stack-bar__seg',
        style: `flex-grow:${stats.byStatus[st.value]};background:${st.color}`,
      }))
      : null);
  if (stats.total) {
    bindTooltip(bar, () => tooltipContent(`${row.name} · ${pluralize(stats.total, 'bug')}`,
      STATUSES.map((st) => ({ label: st.label, value: stats.byStatus[st.value], color: st.color }))));
  }
  return bar;
}

function devCard(row, me) {
  const { stats } = row;
  const isMe = me?.name === row.name;
  return h('li', { class: `card dev-card${isMe ? ' dev-card--me' : ''}` },
    h('div', { class: 'dev-card__head' },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, initials(row.name)),
      h('div', { class: 'dev-card__who' },
        h('h3', { class: 'dev-card__name' }, row.name, isMe && h('span', { class: 'badge badge--primary dev-card__tag' }, 'Tú')),
        h('span', { class: 'dev-card__sub' }, !row.active
          ? 'Ya no está activo'
          : stats.total ? `${formatPercent(stats.rate)} resueltos` : 'Sin bugs asignados'),
      ),
      h('div', { class: 'dev-card__total' },
        h('span', { class: 'dev-card__total-value' }, stats.total),
        h('span', { class: 'dev-card__total-label' }, stats.total === 1 ? 'asignado' : 'asignados')),
    ),
    statusBar(row),
    h('dl', { class: 'dev-card__stats' },
      STATUSES.map((st) => h('div', { class: `dev-stat${stats.byStatus[st.value] ? '' : ' dev-stat--zero'}` },
        h('dt', {}, h('span', { class: `kpi-dot kpi-dot--${st.value}`, 'aria-hidden': 'true' }), st.short),
        h('dd', {}, stats.byStatus[st.value]),
      ))),
  );
}

function syncSprintSelect(state) {
  const select = qs('#team-sprint');
  const activeId = getActiveSprint(state)?.id;
  const options = [
    { value: '', label: 'Todos los sprints' },
    ...state.sprints.map((s) => ({ value: s.id, label: s.id === activeId ? `${s.name} (activo)` : s.name })),
  ];
  const key = JSON.stringify(options);
  if (select.dataset.optionsKey !== key) {
    select.replaceChildren(...options.map((o) => h('option', { value: o.value }, o.label)));
    select.dataset.optionsKey = key;
  }
  select.value = getTeamSprintId(state);
  // Resaltado solo si se aparta del valor por defecto
  select.classList.toggle('is-active', state.teamSprint != null && state.teamSprint !== (activeId ?? ''));
}

export function renderTeam(state) {
  const section = qs('#team-section');
  if (state.status !== 'ready' || state.selected !== TEAM_VIEW || !state.sprints.length) {
    section.hidden = true;
    return;
  }
  section.hidden = false;
  syncSprintSelect(state);

  const team = getTeamStats(state);
  const list = qs('#team-list');
  list.replaceChildren(...(team.rows.length
    ? team.rows.map((row) => devCard(row, state.me))
    : [h('li', { class: 'card empty-state' },
      h('div', { class: 'empty-state__icon' }, icon('user')),
      h('h3', { class: 'empty-state__title' }, 'Sin desarrolladores'),
      h('p', {}, 'Agrega personas con rol Dev en la hoja Usuarios.'))]));

  qs('#team-data').replaceChildren(team.rows.length ? dataTable(
    ['Desarrollador', 'Asignados', ...STATUSES.map((s) => s.label)],
    team.rows.map((r) => [r.name, r.stats.total, ...STATUSES.map((s) => r.stats.byStatus[s.value])]),
  ) : '');
}

/** Cabecera de la vista Equipo. */
export function teamHeader(state) {
  const team = getTeamStats(state);
  const sprintId = getTeamSprintId(state);
  const sprint = state.sprints.find((s) => s.id === sprintId);
  return h('div', { class: 'view-header__text' },
    h('h1', { class: 'view-header__title' }, 'Equipo'),
    h('div', { class: 'view-header__meta' },
      h('span', {}, `Bugs asignados a cada desarrollador · ${sprint ? sprint.name : 'todos los sprints'}`),
      h('span', { class: 'meta-item' }, icon('user'), `${pluralize(team.assigned, 'bug')} ${team.assigned === 1 ? 'asignado' : 'asignados'}`),
      team.unassigned > 0 && h('span', { class: 'meta-item meta-item--warning', title: 'QA debe asignarlos para que se puedan trabajar' },
        icon('alert'), `${pluralize(team.unassigned, 'bug')} sin asignar`),
    ),
  );
}
