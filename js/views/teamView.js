/**
 * Vista Equipo: una tarjeta por persona.
 *   QA   → bugs que reportó y lo que le toca atender (verificar, asignar).
 *   Devs → bugs asignados y en qué estado están.
 */
import { h, icon, qs } from '../utils/dom.js';
import { formatPercent, pluralize } from '../utils/format.js';
import { STATUSES } from '../domain/models.js';
import { getActiveSprint, getQaStats, getTeamSprintId, getTeamStats, TEAM_VIEW } from '../core/selectors.js';
import { bindTooltip, tooltipContent } from '../charts/tooltip.js';
import { dataTable } from '../charts/legend.js';

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
const dot = (status) => h('span', { class: `kpi-dot kpi-dot--${status}`, 'aria-hidden': 'true' });

/** Barra apilada por estado (orden fijo del flujo: el color sigue al estado). */
function statusBar(name, stats) {
  const label = STATUSES.map((st) => `${stats.byStatus[st.value]} ${st.label.toLowerCase()}`).join(', ');
  const bar = h('div', { class: 'stack-bar', role: 'img', 'aria-label': `${name}: ${label}` },
    stats.total
      ? STATUSES.filter((st) => stats.byStatus[st.value] > 0).map((st) => h('span', {
        class: 'stack-bar__seg',
        style: `flex-grow:${stats.byStatus[st.value]};background:${st.color}`,
      }))
      : null);
  if (stats.total) {
    bindTooltip(bar, () => tooltipContent(`${name} · ${pluralize(stats.total, 'bug')}`,
      STATUSES.map((st) => ({ label: st.label, value: stats.byStatus[st.value], color: st.color }))));
  }
  return bar;
}

/**
 * Tarjeta genérica de persona.
 * @param {{ label: string, value: number, marker: Node, tone?: 'attention'|'warning', hint?: string }[]} items
 */
function personCard({ row, me, role, sub, totalLabel, items }) {
  const isMe = me?.name === row.name;
  return h('li', { class: `card dev-card${isMe ? ' dev-card--me' : ''}`, dataset: { role } },
    h('div', { class: 'dev-card__head' },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, initials(row.name)),
      h('div', { class: 'dev-card__who' },
        h('h3', { class: 'dev-card__name' }, row.name, isMe && h('span', { class: 'badge badge--primary dev-card__tag' }, 'Tú')),
        h('span', { class: 'dev-card__sub' }, row.active ? sub : 'Ya no está activo'),
      ),
      h('div', { class: 'dev-card__total' },
        h('span', { class: 'dev-card__total-value' }, row.stats.total),
        h('span', { class: 'dev-card__total-label' }, totalLabel)),
    ),
    statusBar(row.name, row.stats),
    h('dl', { class: 'dev-card__stats' },
      items.map((item) => h('div', {
        class: `dev-stat${item.value ? (item.tone ? ` dev-stat--${item.tone}` : '') : ' dev-stat--zero'}`,
        title: item.hint ?? null,
      },
      h('dt', {}, item.marker, item.label),
      h('dd', {}, item.value)))),
  );
}

function devCard(row, me) {
  const { stats } = row;
  return personCard({
    row, me, role: 'dev',
    sub: stats.total ? `${formatPercent(stats.rate)} resueltos` : 'Sin bugs asignados',
    totalLabel: stats.total === 1 ? 'asignado' : 'asignados',
    items: STATUSES.map((st) => ({ label: st.short, value: stats.byStatus[st.value], marker: dot(st.value) })),
  });
}

function qaCard(row, me) {
  const { stats } = row;
  const sub = !stats.total
    ? 'Sin bugs reportados'
    : [`${formatPercent(stats.rate)} verificados`, row.criticalOpen && pluralize(row.criticalOpen, 'crítico abierto', 'críticos abiertos')]
      .filter(Boolean).join(' · ');
  return personCard({
    row, me, role: 'qa', sub,
    totalLabel: stats.total === 1 ? 'reportado' : 'reportados',
    items: [
      { label: 'Por verificar', value: stats.byStatus.in_review, marker: dot('in_review'), tone: 'attention', hint: 'Correcciones que esperan su revisión' },
      { label: 'Sin asignar', value: row.unassigned, marker: icon('user'), tone: 'warning', hint: 'Bugs abiertos que aún no tienen desarrollador' },
      { label: 'Reabiertos', value: stats.reopened, marker: icon('refresh'), hint: 'Bugs que QA devolvió al menos una vez' },
      { label: 'Verificados', value: stats.resolved, marker: dot('resolved'), hint: 'Bugs que QA aprobó como resueltos' },
    ],
  });
}

const emptyCard = (title, text) => h('li', { class: 'card empty-state' },
  h('div', { class: 'empty-state__icon' }, icon('user')),
  h('h3', { class: 'empty-state__title' }, title),
  h('p', {}, text));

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

  const qa = getQaStats(state);
  qs('#team-qa').replaceChildren(...(qa.length
    ? qa.map((row) => qaCard(row, state.me))
    : [emptyCard('Sin QA', 'Agrega personas con rol QA en la hoja Usuarios.')]));

  const devs = getTeamStats(state).rows;
  qs('#team-list').replaceChildren(...(devs.length
    ? devs.map((row) => devCard(row, state.me))
    : [emptyCard('Sin desarrolladores', 'Agrega personas con rol Dev en la hoja Usuarios.')]));

  qs('#team-data').replaceChildren(
    qa.length ? dataTable(
      ['QA', 'Reportados', 'Por verificar', 'Sin asignar', 'Reabiertos', 'Verificados'],
      qa.map((r) => [r.name, r.stats.total, r.stats.byStatus.in_review, r.unassigned, r.stats.reopened, r.stats.resolved]),
      { summary: 'Ver datos de QA' },
    ) : '',
    devs.length ? dataTable(
      ['Desarrollador', 'Asignados', ...STATUSES.map((s) => s.label)],
      devs.map((r) => [r.name, r.stats.total, ...STATUSES.map((s) => r.stats.byStatus[s.value])]),
      { summary: 'Ver datos de desarrolladores' },
    ) : '',
  );
}

/** Cabecera de la vista Equipo. */
export function teamHeader(state) {
  const team = getTeamStats(state);
  const sprintId = getTeamSprintId(state);
  const sprint = state.sprints.find((s) => s.id === sprintId);
  return h('div', { class: 'view-header__text' },
    h('h1', { class: 'view-header__title' }, 'Equipo'),
    h('div', { class: 'view-header__meta' },
      h('span', {}, `Reportes de QA y bugs de cada desarrollador · ${sprint ? sprint.name : 'todos los sprints'}`),
      h('span', { class: 'meta-item' }, icon('user'), `${pluralize(team.assigned, 'bug')} ${team.assigned === 1 ? 'asignado' : 'asignados'}`),
      team.unassigned > 0 && h('span', { class: 'meta-item meta-item--warning', title: 'QA debe asignarlos para que se puedan trabajar' },
        icon('alert'), `${pluralize(team.unassigned, 'bug')} sin asignar`),
    ),
  );
}
