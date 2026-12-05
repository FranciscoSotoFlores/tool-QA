/**
 * Reporte de bugs por rango de fechas (exportable a PDF).
 * Cálculos puros: no tocan el DOM ni el store.
 */
import { addDays, daysBetween, parseISODate, toISODate, todayISO } from '../utils/format.js';
import { bugStatus, computeStats, getCategoryLabel, getSprintStatus, sortBugs } from './models.js';

/** Qué fecha del bug decide si entra en el rango. */
export const REPORT_BASIS = Object.freeze({
  created: { label: 'Fecha de reporte', short: 'reportados' },
  resolved: { label: 'Fecha de resolución', short: 'resueltos' },
});

/** Períodos rápidos. `range` devuelve { from, to } en 'YYYY-MM-DD' (o null si no aplica). */
export const REPORT_PRESETS = Object.freeze([
  { value: 'sprint', label: 'Sprint en curso', range: ({ activeSprint }) => activeSprint && { from: activeSprint.startDate, to: activeSprint.endDate } },
  { value: '7d', label: 'Últimos 7 días', range: ({ today }) => ({ from: addDays(today, -6), to: today }) },
  { value: '30d', label: 'Últimos 30 días', range: ({ today }) => ({ from: addDays(today, -29), to: today }) },
  { value: 'month', label: 'Este mes', range: ({ today }) => ({ from: `${today.slice(0, 8)}01`, to: today }) },
  {
    value: 'last-month',
    label: 'Mes anterior',
    range: ({ today }) => {
      const first = parseISODate(`${today.slice(0, 8)}01`);
      const lastPrev = new Date(first.getFullYear(), first.getMonth(), 0);
      return { from: toISODate(new Date(lastPrev.getFullYear(), lastPrev.getMonth(), 1)), to: toISODate(lastPrev) };
    },
  },
  { value: 'all', label: 'Desde el inicio', range: ({ today, firstDay }) => ({ from: firstDay ?? today, to: today }) },
  { value: 'custom', label: 'Personalizado', range: () => null },
]);

/** Timestamp ISO o fecha 'YYYY-MM-DD' → día local 'YYYY-MM-DD' (o '' si no hay). */
export function localDay(value) {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : toISODate(date);
}

/** Día del bug según el criterio elegido ('' si no aplica, p. ej. un bug sin resolver). */
export function reportDay(bug, basis) {
  if (basis === 'resolved') return bugStatus(bug) === 'resolved' ? localDay(bug.resolvedAt) : '';
  return localDay(bug.createdAt);
}

/** Primer día con bugs reportados (para "Desde el inicio"). */
export function firstReportDay(bugs) {
  return bugs.reduce((min, bug) => {
    const day = localDay(bug.createdAt);
    return day && (!min || day < min) ? day : min;
  }, '') || null;
}

export function resolvePresetRange(preset, { sprints, bugs, today = todayISO() }) {
  const def = REPORT_PRESETS.find((p) => p.value === preset);
  const activeSprint = sprints.find((s) => getSprintStatus(s, today) === 'active') ?? null;
  return def?.range({ today, activeSprint, firstDay: firstReportDay(bugs) }) ?? null;
}

export function validateReportOptions({ from, to }) {
  const errors = {};
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(from ?? '')) errors.from = 'Indica la fecha de inicio.';
  if (!iso.test(to ?? '')) errors.to = 'Indica la fecha de fin.';
  else if (!errors.from && to < from) errors.to = 'Debe ser igual o posterior a la fecha de inicio.';
  return errors;
}

/**
 * Bugs que entran en el reporte.
 * @param {{from: string, to: string, basis: 'created'|'resolved', sprintId?: string, status?: string, severity?: string}} opts
 */
export function filterReportBugs(bugs, { from, to, basis, sprintId, status, severity }) {
  return bugs.filter((bug) => {
    const day = reportDay(bug, basis);
    if (!day || day < from || day > to) return false;
    if (sprintId && bug.sprintId !== sprintId) return false;
    if (status && bugStatus(bug) !== status) return false;
    if (severity && bug.severity !== severity) return false;
    return true;
  });
}

/** Días que el bug estuvo (o lleva) abierto. */
export function daysOpen(bug, today = todayISO()) {
  const start = localDay(bug.createdAt);
  if (!start) return null;
  const end = bugStatus(bug) === 'resolved' ? localDay(bug.resolvedAt) || today : today;
  return Math.max(0, daysBetween(start, end));
}

function countBy(items, keyOf) {
  const map = new Map();
  for (const item of items) {
    const key = keyOf(item);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map].map(([key, value]) => ({ key, value })).sort((a, b) => b.value - a.value || String(a.key).localeCompare(String(b.key), 'es'));
}

/**
 * Datos completos del reporte.
 * @param {{sprints: object[], bugs: object[], catalog: object}} data
 */
export function buildReport({ sprints, bugs, catalog }, opts, today = todayISO()) {
  const selected = filterReportBugs(bugs, opts);
  const stats = computeStats(selected);

  const resolvedDurations = selected
    .filter((b) => bugStatus(b) === 'resolved' && localDay(b.resolvedAt))
    .map((b) => daysOpen(b, today));
  const avgResolutionDays = resolvedDurations.length
    ? resolvedDurations.reduce((a, b) => a + b, 0) / resolvedDurations.length
    : null;
  const criticalOpen = selected.filter((b) => b.severity === 'critical' && bugStatus(b) !== 'resolved').length;

  const byCategory = countBy(selected, (b) => b.category)
    .map(({ key, value }) => ({ label: getCategoryLabel(catalog, key) || 'Sin categoría', value }));

  // Detalle agrupado por sprint, del más antiguo al más reciente
  const sprintById = new Map(sprints.map((s) => [s.id, s]));
  const groups = [...new Set(selected.map((b) => b.sprintId))]
    .map((id) => ({ sprint: sprintById.get(id) ?? { id, name: 'Sprint eliminado', startDate: '', endDate: '' }, bugs: sortBugs(selected.filter((b) => b.sprintId === id)) }))
    .sort((a, b) => (a.sprint.startDate || '').localeCompare(b.sprint.startDate || ''));

  return { ...opts, today, bugs: selected, stats, avgResolutionDays, criticalOpen, byCategory, groups };
}
