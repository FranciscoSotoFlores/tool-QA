/**
 * Dominio: entidades, reglas de validación y cálculos puros.
 * Sin dependencias del DOM ni del almacenamiento (la creación de registros la hace el backend).
 */
import { todayISO } from '../utils/format.js';

export const SEVERITIES = Object.freeze([
  { value: 'low', label: 'Baja', tone: 'neutral' },
  { value: 'medium', label: 'Media', tone: 'primary' },
  { value: 'high', label: 'Alta', tone: 'warning' },
  { value: 'critical', label: 'Crítica', tone: 'danger' },
]);
export const DEFAULT_SEVERITY = 'medium';
export const getSeverity = (value) => SEVERITIES.find((s) => s.value === value) ?? SEVERITIES[1];

export const LIMITS = Object.freeze({
  sprintName: 80,
  bugTitle: 200,
  bugDescription: 20_000,
  imagesPerBug: 10,
  comment: 2000,
});

/* Flujo de trabajo ------------------------------------------------------ */

export const ROLES = Object.freeze({ qa: 'QA', dev: 'Dev' });

/** Estados del bug en orden de avance. `tone` = variante de badge; `color` = serie de gráficos. */
export const STATUSES = Object.freeze([
  { value: 'pending', label: 'Pendiente', short: 'Pendientes', tone: 'warning', icon: 'clock', color: 'var(--chart-pending)' },
  { value: 'in_progress', label: 'En progreso', short: 'En progreso', tone: 'primary', icon: 'play', color: 'var(--chart-progress)' },
  { value: 'in_review', label: 'Por verificar', short: 'Por verificar', tone: 'review', icon: 'eye', color: 'var(--chart-review)' },
  { value: 'resolved', label: 'Resuelto', short: 'Resueltos', tone: 'success', icon: 'check', color: 'var(--chart-resolved)' },
]);
const STATUS_BY_VALUE = Object.fromEntries(STATUSES.map((s) => [s.value, s]));
export const getStatus = (value) => STATUS_BY_VALUE[value] ?? STATUS_BY_VALUE.pending;

/** Estado de un bug (los antiguos sin `status` se derivan de `resolved`). */
export const bugStatus = (bug) => (STATUS_BY_VALUE[bug.status] ? bug.status : bug.resolved ? 'resolved' : 'pending');

/**
 * Transiciones permitidas (espejo de las reglas del backend, que es quien manda).
 * `comment`: none | optional | required.
 */
export const TRANSITIONS = Object.freeze({
  start: {
    label: 'Iniciar', icon: 'play', tone: 'secondary', roles: ['dev'], from: ['pending'], to: 'in_progress', comment: 'none',
    done: 'Bug en progreso',
  },
  submit: {
    label: 'Enviar a QA', icon: 'send', tone: 'primary', roles: ['dev'], from: ['pending', 'in_progress'], to: 'in_review', comment: 'optional',
    title: 'Enviar a verificación de QA', commentLabel: 'Observación para QA',
    placeholder: 'Qué se corrigió, dónde probarlo, rama o versión…', done: 'Enviado a verificación de QA',
  },
  approve: {
    label: 'Aprobar', icon: 'check', tone: 'primary', roles: ['qa'], from: ['pending', 'in_progress', 'in_review'], to: 'resolved', comment: 'optional',
    title: 'Aprobar corrección', commentLabel: 'Comentario', placeholder: 'Verificado en…', done: 'Bug resuelto',
  },
  reject: {
    label: 'Rechazar', icon: 'x', tone: 'danger-ghost', roles: ['qa'], from: ['in_review'], to: 'pending', comment: 'required',
    title: 'Rechazar corrección', commentLabel: 'Motivo del rechazo',
    placeholder: 'Qué sigue fallando y cómo reproducirlo…', done: 'Devuelto a pendiente',
  },
  reopen: {
    label: 'Reabrir', icon: 'refresh', tone: 'secondary', roles: ['qa'], from: ['resolved'], to: 'pending', comment: 'required',
    title: 'Reabrir bug', commentLabel: 'Motivo de la reapertura', placeholder: 'Volvió a ocurrir cuando…', done: 'Bug reabierto',
  },
});

/** Un dev solo actúa (Iniciar, Enviar a QA) sobre bugs asignados a él; sin asignar, no. */
export function canActOn(bug, me) {
  if (!me) return false;
  return me.role === 'qa' || (Boolean(bug.assignee) && bug.assignee === me.name);
}

/** Transiciones disponibles para el usuario actual sobre un bug. */
export function getAvailableTransitions(bug, me) {
  if (!canActOn(bug, me)) return [];
  const status = bugStatus(bug);
  return Object.entries(TRANSITIONS)
    .filter(([, t]) => t.roles.includes(me.role) && t.from.includes(status))
    .map(([key, t]) => (key === 'approve' && status !== 'in_review'
      ? { key, ...t, label: 'Marcar resuelto', title: 'Marcar como resuelto' }
      : { key, ...t }));
}

/**
 * "Mi bandeja": lo que espera una acción del usuario.
 *   Dev → sus bugs pendientes o en progreso.  QA → los bugs por verificar.
 */
export function isInInbox(bug, me) {
  if (!me) return false;
  const status = bugStatus(bug);
  if (me.role === 'qa') return status === 'in_review';
  return bug.assignee === me.name && (status === 'pending' || status === 'in_progress');
}

export const SPRINT_STATUS = Object.freeze({
  planned: { label: 'Planificado', tone: 'primary' },
  active: { label: 'En curso', tone: 'success' },
  finished: { label: 'Finalizado', tone: 'neutral' },
});

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/* Validación ----------------------------------------------------------- */

export function validateSprint(input) {
  const errors = {};
  const name = String(input.name ?? '').trim();
  if (!name) errors.name = 'El nombre es obligatorio.';
  else if (name.length > LIMITS.sprintName) errors.name = `Máximo ${LIMITS.sprintName} caracteres.`;

  if (!ISO_DATE.test(input.startDate ?? '')) errors.startDate = 'Indica la fecha de inicio.';
  if (!ISO_DATE.test(input.endDate ?? '')) errors.endDate = 'Indica la fecha de finalización.';
  else if (!errors.startDate && input.endDate < input.startDate) {
    errors.endDate = 'Debe ser igual o posterior a la fecha de inicio.';
  }
  return errors;
}

/**
 * @param {object} input
 * @param {{developers: string[], categories: {value: string, label: string}[]}} catalog
 */
export function validateBug(input, catalog = EMPTY_CATALOG) {
  const errors = {};
  const title = String(input.title ?? '').trim();
  if (!title) errors.title = 'El título es obligatorio.';
  else if (title.length > LIMITS.bugTitle) errors.title = `Máximo ${LIMITS.bugTitle} caracteres.`;

  const description = String(input.description ?? '');
  if (!description.trim()) errors.description = 'La descripción es obligatoria.';
  else if (description.length > LIMITS.bugDescription) {
    errors.description = `Máximo ${LIMITS.bugDescription.toLocaleString('es')} caracteres.`;
  }

  if (!SEVERITIES.some((s) => s.value === input.severity)) errors.severity = 'Selecciona una severidad.';
  if (!catalog.categories.some((c) => c.value === input.category)) errors.category = 'Selecciona una categoría.';
  if (input.assignee && !catalog.developers.includes(input.assignee)) errors.assignee = 'Selecciona un desarrollador de la lista.';
  return errors;
}

/* Catálogos (vienen del backend) ---------------------------------------- */

export const EMPTY_CATALOG = Object.freeze({ developers: [], qa: [], categories: [] });

const toNames = (list) => (Array.isArray(list) ? list.map(String) : []);

export function normalizeCatalog(catalog) {
  return {
    developers: toNames(catalog?.developers),
    qa: toNames(catalog?.qa),
    categories: Array.isArray(catalog?.categories)
      ? catalog.categories.filter((c) => c && c.value).map((c) => ({ value: String(c.value), label: String(c.label ?? c.value) }))
      : [],
  };
}

/** Usuario autenticado (viene del backend). */
export function normalizeUser(user) {
  if (!user?.name) return null;
  return { id: String(user.id ?? ''), name: String(user.name), role: user.role === 'qa' ? 'qa' : 'dev', legacy: user.legacy === true };
}

export const getCategoryLabel = (catalog, value) =>
  catalog.categories.find((c) => c.value === value)?.label ?? value ?? '';

/* Cálculos -------------------------------------------------------------- */

export function getSprintStatus(sprint, today = todayISO()) {
  if (today < sprint.startDate) return 'planned';
  if (today > sprint.endDate) return 'finished';
  return 'active';
}

export function computeStats(bugs) {
  const bySeverity = Object.fromEntries(SEVERITIES.map((s) => [s.value, 0]));
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s.value, 0]));
  let reopened = 0;
  for (const bug of bugs) {
    byStatus[bugStatus(bug)] += 1;
    if (bug.severity in bySeverity) bySeverity[bug.severity] += 1;
    if (Number(bug.reopenCount) > 0) reopened += 1;
  }
  const total = bugs.length;
  const resolved = byStatus.resolved;
  return { total, resolved, open: total - resolved, rate: total ? resolved / total : 0, byStatus, bySeverity, reopened };
}

export const sortSprints = (list) =>
  [...list].sort((a, b) => b.startDate.localeCompare(a.startDate) || b.createdAt.localeCompare(a.createdAt));

/** Peso de la severidad para ordenar: Crítica (3) → Baja (0). */
const severityRank = (bug) => Math.max(0, SEVERITIES.findIndex((s) => s.value === bug.severity));

/** Orden del flujo: Pendiente (0) → En progreso → Por verificar → Resuelto (3). */
const statusRank = (bug) => STATUSES.findIndex((s) => s.value === bugStatus(bug));

/**
 * Primero por estado (pendientes, en progreso, por verificar, resueltos); dentro de
 * cada estado, por severidad (Crítica primero, Baja al final) y luego el más reciente.
 */
export const sortBugs = (list) =>
  [...list].sort((a, b) =>
    statusRank(a) - statusRank(b) || severityRank(b) - severityRank(a) || b.createdAt.localeCompare(a.createdAt));
