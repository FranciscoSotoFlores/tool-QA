/**
 * Dominio: entidades, reglas de validación y cálculos puros.
 * Sin dependencias del DOM ni del almacenamiento.
 */
import { uid } from '../utils/id.js';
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
});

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

export function validateBug(input) {
  const errors = {};
  const title = String(input.title ?? '').trim();
  if (!title) errors.title = 'El título es obligatorio.';
  else if (title.length > LIMITS.bugTitle) errors.title = `Máximo ${LIMITS.bugTitle} caracteres.`;

  if (String(input.description ?? '').length > LIMITS.bugDescription) {
    errors.description = `Máximo ${LIMITS.bugDescription.toLocaleString('es')} caracteres.`;
  }
  if (!SEVERITIES.some((s) => s.value === input.severity)) errors.severity = 'Selecciona una severidad.';
  return errors;
}

/* Normalización / construcción ------------------------------------------ */

export const normalizeSprintInput = (input) => ({
  name: String(input.name).trim(),
  startDate: input.startDate,
  endDate: input.endDate,
});

export const normalizeBugInput = (input) => ({
  title: String(input.title).trim(),
  description: String(input.description ?? '').replace(/\s+$/, ''),
  severity: input.severity ?? DEFAULT_SEVERITY,
});

export function buildSprint(input, now) {
  return { id: uid(), ...normalizeSprintInput(input), createdAt: now, updatedAt: now };
}

/** Todo bug nace como NO resuelto. */
export function buildBug(input, images, now) {
  return {
    id: uid(),
    sprintId: input.sprintId,
    ...normalizeBugInput(input),
    resolved: false,
    images,
    createdAt: now,
    updatedAt: now,
    resolvedAt: '',
  };
}

const BUG_PATCHABLE = ['title', 'description', 'severity', 'resolved', 'images'];

/** Aplica un parche y gestiona la fecha de resolución. */
export function patchBug(bug, patch, now) {
  const next = { ...bug };
  for (const key of BUG_PATCHABLE) if (key in patch) next[key] = patch[key];
  if ('title' in patch || 'description' in patch) Object.assign(next, normalizeBugInput(next));
  if (next.resolved !== bug.resolved) next.resolvedAt = next.resolved ? now : '';
  next.updatedAt = now;
  return next;
}

/* Cálculos -------------------------------------------------------------- */

export function getSprintStatus(sprint, today = todayISO()) {
  if (today < sprint.startDate) return 'planned';
  if (today > sprint.endDate) return 'finished';
  return 'active';
}

export function computeStats(bugs) {
  const bySeverity = Object.fromEntries(SEVERITIES.map((s) => [s.value, 0]));
  let resolved = 0;
  for (const bug of bugs) {
    if (bug.resolved) resolved += 1;
    if (bug.severity in bySeverity) bySeverity[bug.severity] += 1;
  }
  const total = bugs.length;
  return { total, resolved, pending: total - resolved, rate: total ? resolved / total : 0, bySeverity };
}

export const sortSprints = (list) =>
  [...list].sort((a, b) => b.startDate.localeCompare(a.startDate) || b.createdAt.localeCompare(a.createdAt));

export const sortBugs = (list) => [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
