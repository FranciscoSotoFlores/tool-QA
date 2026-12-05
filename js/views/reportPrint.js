/**
 * Documento del reporte de bugs, pensado para imprimir / "Guardar como PDF" (A4).
 * Se monta en #print-root solo mientras dura la impresión; la CSS de impresión
 * (css/print.css) oculta el resto de la app.
 */
import { h, icon } from '../utils/dom.js';
import { formatDate, formatDateTime, formatPercent, nowISO, pluralize } from '../utils/format.js';
import { renderRichText } from '../utils/richText.js';
import { bugStatus, getCategoryLabel, getSeverity, getStatus, SEVERITIES, STATUSES } from '../domain/models.js';
import { daysOpen, localDay, REPORT_BASIS } from '../domain/report.js';
import { donutChart } from '../charts/donut.js';
import { legend } from '../charts/legend.js';

const SEVERITY_COLOR = Object.freeze({ low: '#a1a1aa', medium: '#257de0', high: '#f18a59', critical: '#dc3c3d' });
const MAX_CATEGORIES = 6;

const numberFmt = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });
const dot = (color) => h('span', { class: 'report-dot', style: `background:${color}`, 'aria-hidden': 'true' });

/* Encabezado ------------------------------------------------------------- */

function head(report, { author, filters }) {
  const basis = REPORT_BASIS[report.basis];
  return h('header', { class: 'report__head' },
    h('div', { class: 'report__brand' }, h('span', { class: 'report__logo' }, icon('bug')), 'QA Tracker'),
    h('h1', { class: 'report__title' }, 'Reporte de bugs'),
    h('p', { class: 'report__range' }, `${formatDate(report.from)} – ${formatDate(report.to)}`),
    h('dl', { class: 'report__meta' },
      metaItem('Criterio', `Bugs ${basis.short} en el período`),
      filters.length > 0 && metaItem('Filtros', filters.join(' · ')),
      metaItem('Generado', `${formatDateTime(nowISO())}${author ? ` · ${author}` : ''}`),
    ),
  );
}

const metaItem = (term, value) => h('div', {}, h('dt', {}, term), h('dd', {}, value));

/* Indicadores ------------------------------------------------------------ */

function kpis(report) {
  const { stats } = report;
  const tile = (label, value, foot, accent) => h('div', { class: `report-kpi${accent ? ' report-kpi--accent' : ''}` },
    h('span', { class: 'report-kpi__label' }, label),
    h('span', { class: 'report-kpi__value' }, value),
    h('span', { class: 'report-kpi__foot' }, foot));
  const avg = report.avgResolutionDays;
  return h('section', { class: 'report__kpis', 'aria-label': 'Indicadores' },
    tile('Bugs', stats.total, `${REPORT_BASIS[report.basis].short} en el período`),
    tile('Resueltos', stats.resolved, `${formatPercent(stats.rate)} del total`),
    tile('Abiertos', stats.open, 'sin verificar todavía'),
    tile('Críticos abiertos', report.criticalOpen, 'requieren atención', report.criticalOpen > 0),
    tile('Reabiertos', stats.reopened, 'al menos una vez'),
    tile('Tiempo de resolución', avg == null ? '—' : `${numberFmt.format(avg)} d`, 'promedio de los resueltos'),
  );
}

/* Gráficos --------------------------------------------------------------- */

function panel(title, ...content) {
  return h('div', { class: 'report-panel' }, h('h3', { class: 'report-panel__title' }, title), ...content);
}

function barRows(items, max = Math.max(1, ...items.map((i) => i.value))) {
  return h('ul', { class: 'report-bars' }, items.map((item) => h('li', { class: 'report-bars__row' },
    h('span', { class: 'report-bars__label' }, item.color && dot(item.color), item.label),
    h('span', { class: 'report-bars__track' },
      h('span', { class: 'report-bars__fill', style: `width:${(item.value / max) * 100}%;${item.color ? `background:${item.color}` : ''}` })),
    h('span', { class: 'report-bars__value' }, item.value),
  )));
}

function charts(report) {
  const { stats } = report;
  const series = STATUSES.map((s) => ({ key: s.value, label: s.label, color: s.color, value: stats.byStatus[s.value] }));

  const categories = report.byCategory.slice(0, MAX_CATEGORIES);
  const rest = report.byCategory.slice(MAX_CATEGORIES).reduce((sum, c) => sum + c.value, 0);
  if (rest) categories.push({ label: 'Otras', value: rest });

  return h('section', { class: 'report__charts', 'aria-label': 'Distribución' },
    panel('Estado',
      h('div', { class: 'report-donut' },
        donutChart({
          segments: series,
          centerValue: formatPercent(stats.rate),
          centerLabel: 'resueltos',
          ariaLabel: series.map((s) => `${s.value} ${s.label.toLowerCase()}`).join(', '),
          size: 112,
          thickness: 14,
        }),
        legend(series.map((s) => ({ label: s.label, color: s.color, value: s.value })), { stacked: true }))),
    panel('Severidad', barRows(SEVERITIES.map((s) => ({ label: s.label, value: stats.bySeverity[s.value], color: SEVERITY_COLOR[s.value] })).reverse())),
    panel('Categoría', barRows(categories)),
  );
}

/* Detalle ---------------------------------------------------------------- */

function bugRows(bug, index, { catalog, includeDescription, today }) {
  const status = getStatus(bugStatus(bug));
  const severity = getSeverity(bug.severity);
  const resolved = status.value === 'resolved';
  const reopened = Number(bug.reopenCount) || 0;
  const days = daysOpen(bug, today);
  const sub = [
    getCategoryLabel(catalog, bug.category),
    bug.reportedBy && `Reportó ${bug.reportedBy}`,
  ].filter(Boolean).join(' · ');

  const rows = [h('tr', { class: 'report-bug' },
    h('td', { class: 'num muted' }, index),
    h('td', { class: 'report-bug__main' },
      h('span', { class: 'report-bug__title' }, bug.title),
      h('span', { class: 'report-bug__sub' }, sub, reopened > 0 && h('span', { class: 'report-tag' }, `Reabierto ×${reopened}`))),
    h('td', {}, h('span', { class: 'report-pill' }, dot(SEVERITY_COLOR[severity.value]), severity.label)),
    h('td', {}, h('span', { class: 'report-pill' }, dot(status.color), status.label)),
    h('td', { class: bug.assignee ? '' : 'muted' }, bug.assignee || 'Sin asignar'),
    h('td', { class: 'nowrap' }, formatDate(localDay(bug.createdAt))),
    h('td', { class: `nowrap${resolved ? '' : ' muted'}` }, resolved ? formatDate(localDay(bug.resolvedAt)) : '—'),
    h('td', { class: 'num' }, days ?? '—'),
  )];

  if (includeDescription && String(bug.description ?? '').trim()) {
    rows.push(h('tr', { class: 'report-bug__desc' },
      h('td'),
      h('td', { colspan: 7 }, h('div', { class: 'rich-text' }, renderRichText(bug.description)))));
  }
  // Un <tbody> por bug: la fila y su descripción no se separan entre páginas
  return h('tbody', { class: 'report-bug-group' }, rows);
}

function detail(report, opts) {
  return h('section', { class: 'report__section report__detail' },
    h('h2', { class: 'report__h2' }, 'Detalle de bugs'),
    report.groups.map(({ sprint, bugs }) => h('div', { class: 'report-sprint' },
      h('div', { class: 'report-sprint__head' },
        h('h3', { class: 'report-sprint__name' }, sprint.name),
        h('span', { class: 'report-sprint__meta' },
          sprint.startDate && `${formatDate(sprint.startDate)} – ${formatDate(sprint.endDate)} · `,
          pluralize(bugs.length, 'bug'))),
      h('table', { class: 'report-table' },
        h('colgroup', {},
          h('col', { style: 'width:4%' }), h('col', { style: 'width:31%' }), h('col', { style: 'width:10%' }),
          h('col', { style: 'width:13%' }), h('col', { style: 'width:13%' }), h('col', { style: 'width:12%' }),
          h('col', { style: 'width:12%' }), h('col', { style: 'width:5%' })),
        h('thead', {}, h('tr', {},
          h('th', { scope: 'col', class: 'num' }, '#'),
          h('th', { scope: 'col' }, 'Bug'),
          h('th', { scope: 'col' }, 'Severidad'),
          h('th', { scope: 'col' }, 'Estado'),
          h('th', { scope: 'col' }, 'Asignado'),
          h('th', { scope: 'col' }, 'Reportado'),
          h('th', { scope: 'col' }, 'Resuelto'),
          h('th', { scope: 'col', class: 'num', title: 'Días abierto' }, 'Días'))),
        bugs.map((bug, i) => bugRows(bug, i + 1, opts)),
      ),
    )),
  );
}

/* Documento -------------------------------------------------------------- */

/**
 * @param {object} report resultado de buildReport()
 * @param {{catalog: object, author?: string, filters?: string[], includeDescription?: boolean}} opts
 */
export function renderReport(report, { catalog, author = '', filters = [], includeDescription = false }) {
  return h('article', { id: 'print-root', class: 'report', lang: 'es' },
    head(report, { author, filters }),
    kpis(report),
    report.stats.total > 0 && charts(report),
    report.groups.length > 0
      ? detail(report, { catalog, includeDescription, today: report.today })
      : h('p', { class: 'report__empty' }, 'No hay bugs en este período con los filtros elegidos.'),
  );
}

/** Monta el reporte, abre el diálogo de impresión del navegador y lo retira al terminar. */
export function printReport(report, opts) {
  document.getElementById('print-root')?.remove();
  const root = renderReport(report, opts);
  document.body.append(root);
  document.body.classList.add('is-printing-report');

  // El título del documento es el nombre sugerido del PDF
  const previousTitle = document.title;
  document.title = `Reporte de bugs ${report.from} a ${report.to}`;

  const cleanup = () => {
    root.remove();
    document.body.classList.remove('is-printing-report');
    document.title = previousTitle;
  };
  window.addEventListener('afterprint', cleanup, { once: true });
  // Un frame para que el navegador aplique estilos antes de abrir el diálogo
  requestAnimationFrame(() => window.print());
}
