/** Cabecera de la vista actual + indicadores (KPIs). */
import { h, icon, qs } from '../utils/dom.js';
import { daysBetween, formatDate, formatPercent, pluralize, todayISO } from '../utils/format.js';
import { getSprintStatus, STATUSES } from '../domain/models.js';
import { getInboxBugs, getScopeStats, getSelectedSprint, isQa, TEAM_VIEW } from '../core/selectors.js';
import { teamHeader } from './teamView.js';
import { sprintStatusBadge } from '../ui/badges.js';

function emptyState({ iconName, title, text, action }) {
  return h('div', { class: 'card empty-state' },
    h('div', { class: 'empty-state__icon' }, icon(iconName)),
    h('h2', { class: 'empty-state__title' }, title),
    text && h('p', {}, text),
    action,
  );
}

function sprintTiming(sprint) {
  const status = getSprintStatus(sprint);
  const today = todayISO();
  if (status === 'active') {
    const left = daysBetween(today, sprint.endDate);
    return left === 0 ? 'Termina hoy' : `Quedan ${pluralize(left, 'día')}`;
  }
  if (status === 'planned') return `Empieza en ${pluralize(daysBetween(today, sprint.startDate), 'día')}`;
  return `Duró ${pluralize(daysBetween(sprint.startDate, sprint.endDate) + 1, 'día')}`;
}

function renderLoading(root, kpis) {
  root.replaceChildren(h('div', { class: 'view-header__text', style: 'width:100%' },
    h('div', { class: 'skeleton', style: 'height:2rem;width:40%' }),
    h('div', { class: 'skeleton', style: 'height:1rem;width:25%' })));
  kpis.replaceChildren(...[1, 2, 3, 4, 5].map(() => h('div', { class: 'card kpi' }, h('div', { class: 'skeleton', style: 'height:3.5rem' }))));
}

export function renderHeader(state) {
  const root = qs('#view-header');
  const kpis = qs('#kpis');

  if (state.status === 'loading' || state.status === 'idle') return renderLoading(root, kpis);

  if (state.status === 'unconfigured') {
    kpis.replaceChildren();
    root.replaceChildren(emptyState({
      iconName: 'settings',
      title: 'Conecta con Google Sheets',
      text: 'Todos los sprints, bugs y evidencias se guardan en Google Sheets. Ingresa la URL de la Web App y tu token personal de acceso para empezar.',
      action: h('button', { class: 'btn btn--primary', type: 'button', 'data-action': 'open-settings' }, icon('settings'), 'Configurar conexión'),
    }));
    return;
  }

  if (state.status === 'error') {
    kpis.replaceChildren();
    root.replaceChildren(emptyState({
      iconName: 'alert',
      title: 'No se pudieron cargar los datos',
      text: state.error,
      action: h('div', { class: 'view-header__actions' },
        h('button', { class: 'btn btn--secondary', type: 'button', 'data-action': 'open-settings' }, icon('settings'), 'Configuración'),
        h('button', { class: 'btn btn--primary', type: 'button', 'data-action': 'retry' }, icon('refresh'), 'Reintentar')),
    }));
    return;
  }

  if (!state.sprints.length) {
    kpis.replaceChildren();
    root.replaceChildren(isQa(state)
      ? emptyState({
        iconName: 'calendar',
        title: 'Crea tu primer sprint',
        text: 'Los bugs se organizan por sprint. Define un nombre y sus fechas de inicio y fin para empezar a reportar.',
        action: h('button', { class: 'btn btn--primary', type: 'button', 'data-action': 'new-sprint' }, icon('plus'), 'Nuevo sprint'),
      })
      : emptyState({
        iconName: 'calendar',
        title: 'Aún no hay sprints',
        text: 'Cuando QA cree un sprint y reporte bugs, aparecerán aquí.',
      }));
    return;
  }

  if (state.selected === TEAM_VIEW) {
    kpis.replaceChildren();
    root.replaceChildren(teamHeader(state));
    return;
  }

  const sprint = getSelectedSprint(state);
  root.replaceChildren(...[sprint ? sprintHeader(sprint) : overviewHeader(state)].flat());
  kpis.replaceChildren(...kpiTiles(getScopeStats(state)));
}

function overviewHeader(state) {
  const inbox = getInboxBugs(state, state.bugs).length;
  const inboxText = state.me?.role === 'qa' ? 'por verificar' : 'asignados por atender';
  return h('div', { class: 'view-header__text' },
    h('h1', { class: 'view-header__title' }, 'Resumen general'),
    h('div', { class: 'view-header__meta' },
      h('span', {}, `${pluralize(state.sprints.length, 'sprint')} · ${pluralize(state.bugs.length, 'bug')} reportados`),
      state.me && h('span', { class: `meta-item inbox-note${inbox ? ' inbox-note--active' : ''}` },
        icon('inbox'), `Tu bandeja: ${pluralize(inbox, 'bug')} ${inboxText}`)),
  );
}

function sprintHeader(sprint) {
  return [
    h('div', { class: 'view-header__text' },
      h('h1', { class: 'view-header__title' }, sprint.name),
      h('div', { class: 'view-header__meta' },
        sprintStatusBadge(getSprintStatus(sprint)),
        h('span', { class: 'meta-item' }, icon('calendar'), `${formatDate(sprint.startDate)} – ${formatDate(sprint.endDate)}`),
        h('span', { class: 'meta-item' }, icon('clock'), sprintTiming(sprint)),
      ),
    ),
    h('div', { class: 'view-header__actions qa-only' },
      h('button', { class: 'btn btn--secondary', type: 'button', 'data-action': 'edit-sprint', 'data-id': sprint.id }, icon('edit'), 'Editar'),
      h('button', { class: 'btn btn--danger-ghost', type: 'button', 'data-action': 'delete-sprint', 'data-id': sprint.id }, icon('trash'), 'Eliminar'),
    ),
  ];
}

function kpiTiles(stats) {
  const tile = (label, value, foot, dot) => h('article', { class: 'card kpi' },
    h('span', { class: 'kpi__label' }, dot && h('span', { class: `kpi-dot kpi-dot--${dot}`, 'aria-hidden': 'true' }), label),
    h('span', { class: 'kpi__value' }, value),
    foot,
  );
  const percent = Math.round(stats.rate * 100);
  const FOOT = { pending: 'sin iniciar', in_progress: 'en desarrollo', in_review: 'esperan a QA', resolved: 'verificados por QA' };
  return [
    tile('Total de bugs', stats.total, h('div', { class: 'kpi__foot-group' },
      h('span', { class: 'kpi__foot' }, `${formatPercent(stats.rate)} resueltos`),
      h('div', { class: 'progress', role: 'progressbar', 'aria-valuenow': percent, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': 'Tasa de resolución' },
        h('div', { class: 'progress__bar', style: `width:${percent}%` })))),
    ...STATUSES.map((st) => tile(st.short, stats.byStatus[st.value], h('span', { class: 'kpi__foot' }, FOOT[st.value]), st.value)),
  ];
}
