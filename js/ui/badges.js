/** Badges reutilizables (estado siempre con icono + texto, nunca solo color). */
import { h, icon } from '../utils/dom.js';
import { getSeverity, getStatus, ROLES, SPRINT_STATUS } from '../domain/models.js';

/** Estado del bug (pendiente, en progreso, por verificar, resuelto). */
export function statusBadge(value) {
  const status = getStatus(value);
  return h('span', { class: `badge badge--${status.tone}`, title: 'Estado' }, icon(status.icon), status.label);
}

export const roleBadge = (role) => h('span', { class: `badge badge--${role === 'qa' ? 'review' : 'neutral'}` }, ROLES[role] ?? role);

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
