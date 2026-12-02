/** Badges reutilizables (estado siempre con icono + texto, nunca solo color). */
import { h, icon } from '../utils/dom.js';
import { getSeverity, SPRINT_STATUS } from '../domain/models.js';

export const statusBadge = (resolved) => (resolved
  ? h('span', { class: 'badge badge--success' }, icon('check'), 'Resuelto')
  : h('span', { class: 'badge badge--warning' }, icon('clock'), 'Pendiente'));

export function severityBadge(value) {
  const severity = getSeverity(value);
  return h('span', { class: `badge badge--${severity.tone}`, title: 'Severidad' }, severity.label);
}

export function sprintStatusBadge(status) {
  const meta = SPRINT_STATUS[status];
  return h('span', { class: `badge badge--${meta.tone}` }, meta.label);
}

export const categoryBadge = (label) =>
  label ? h('span', { class: 'badge badge--neutral', title: 'Categoría' }, icon('tag'), label) : null;
