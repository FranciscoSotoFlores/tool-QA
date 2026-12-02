/** Panel de estadísticas: dona de estado, severidad y (en el resumen) bugs por sprint. */
import { h, qs } from '../utils/dom.js';
import { formatPercent } from '../utils/format.js';
import { SEVERITIES } from '../domain/models.js';
import { getScopeStats, getSelectedSprint, getStatsBySprint } from '../core/selectors.js';
import { donutChart } from '../charts/donut.js';
import { barListChart, stackedBarChart } from '../charts/bars.js';
import { dataTable, legend } from '../charts/legend.js';

const MAX_SPRINTS_IN_CHART = 12;

const SERIES = Object.freeze([
  { key: 'resolved', label: 'Resueltos', color: 'var(--chart-resolved)' },
  { key: 'pending', label: 'Pendientes', color: 'var(--chart-pending)' },
]);

function chartCard({ title, subtitle, wide = false, center = false }) {
  const plot = h('div', { class: `chart-card__plot${center ? ' chart-card__plot--center' : ''}` });
  const footer = h('div');
  const el = h('article', { class: `card chart-card${wide ? ' chart-card--wide' : ''}` },
    h('header', { class: 'chart-card__head' },
      h('h2', { class: 'chart-card__title' }, title),
      subtitle && h('p', { class: 'chart-card__subtitle' }, subtitle)),
    plot,
    footer,
  );
  return { el, plot, footer };
}

const emptyPlot = (text = 'Sin bugs reportados todavía.') => h('p', { class: 'chart-card__empty' }, text);

/* Cada tarjeta se crea primero y se dibuja después de estar en el DOM (para medir su ancho). */

function statusCard(stats) {
  const card = chartCard({ title: 'Estado de los bugs', subtitle: 'Resueltos frente a pendientes', center: true });
  const draw = () => {
    if (!stats.total) return card.plot.replaceChildren(emptyPlot());
    card.plot.replaceChildren(
      donutChart({
        segments: SERIES.map((s) => ({ ...s, value: stats[s.key] })),
        centerValue: formatPercent(stats.rate),
        centerLabel: 'resueltos',
        ariaLabel: `${stats.resolved} resueltos y ${stats.pending} pendientes de ${stats.total} bugs`,
      }),
      legend(SERIES.map((s) => ({ label: s.label, color: s.color, value: stats[s.key] })), { stacked: true }),
    );
    card.footer.replaceChildren(dataTable(['Estado', 'Bugs', '%'],
      SERIES.map((s) => [s.label, stats[s.key], formatPercent(stats[s.key] / stats.total)])));
  };
  return { el: card.el, draw };
}

function severityCard(stats) {
  const card = chartCard({ title: 'Bugs por severidad', subtitle: 'Cantidad reportada en cada nivel' });
  const items = SEVERITIES.map((s) => ({ label: s.label, value: stats.bySeverity[s.value] }));
  const draw = () => {
    if (!stats.total) return card.plot.replaceChildren(emptyPlot());
    card.plot.replaceChildren(barListChart({
      items,
      width: card.plot.clientWidth,
      color: 'var(--chart-series)',
      ariaLabel: items.map((i) => `${i.label}: ${i.value}`).join(', '),
    }));
    card.footer.replaceChildren(dataTable(['Severidad', 'Bugs'], items.map((i) => [i.label, i.value])));
  };
  return { el: card.el, draw };
}

function sprintsCard(state) {
  const rows = getStatsBySprint(state)
    .sort((a, b) => a.sprint.startDate.localeCompare(b.sprint.startDate))
    .slice(-MAX_SPRINTS_IN_CHART);
  const card = chartCard({
    title: 'Bugs por sprint',
    subtitle: rows.length === MAX_SPRINTS_IN_CHART ? `Últimos ${MAX_SPRINTS_IN_CHART} sprints` : 'Resueltos y pendientes por sprint',
    wide: true,
  });
  const draw = () => {
    if (!rows.some((r) => r.stats.total)) return card.plot.replaceChildren(emptyPlot());
    card.plot.replaceChildren(
      legend(SERIES.map((s) => ({ label: s.label, color: s.color }))),
      stackedBarChart({
        categories: rows.map((r) => ({ label: r.sprint.name, values: { resolved: r.stats.resolved, pending: r.stats.pending } })),
        series: SERIES,
        width: card.plot.clientWidth,
        ariaLabel: 'Bugs resueltos y pendientes por sprint',
      }),
    );
    card.plot.firstChild.style.marginBottom = 'var(--space-3)';
    card.footer.replaceChildren(dataTable(['Sprint', 'Resueltos', 'Pendientes', 'Total'],
      rows.map((r) => [r.sprint.name, r.stats.resolved, r.stats.pending, r.stats.total])));
  };
  return { el: card.el, draw };
}

export function renderStats(state) {
  const root = qs('#charts');
  if (state.status !== 'ready' || !state.sprints.length) {
    root.hidden = true;
    root.replaceChildren();
    return;
  }

  const stats = getScopeStats(state);
  const cards = [statusCard(stats), severityCard(stats)];
  if (!getSelectedSprint(state)) cards.push(sprintsCard(state));

  root.hidden = false;
  root.replaceChildren(...cards.map((c) => c.el));
  cards.forEach((c) => c.draw());
}
