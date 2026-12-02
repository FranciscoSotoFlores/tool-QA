/** Vista de detalle de un bug. */
import { h, icon } from '../utils/dom.js';
import { formatDateTime } from '../utils/format.js';
import { renderRichText } from '../utils/richText.js';
import { openModal } from './modal.js';
import { openLightbox } from './lightbox.js';
import { categoryBadge, severityBadge, statusBadge } from './badges.js';

/**
 * @param {object} bug
 * @param {{ sprintName: string, categoryLabel: string, onEdit: Function, onDelete: Function, onToggle: Function }} handlers
 */
export function openBugDetail(bug, { sprintName, categoryLabel, onEdit, onDelete, onToggle }) {
  const dates = h('dl', { class: 'detail-dates' },
    h('div', {}, h('dt', {}, 'Asignado a'), h('dd', {}, bug.assignee || 'Sin asignar')),
    h('div', {}, h('dt', {}, 'Reportado'), h('dd', {}, formatDateTime(bug.createdAt))),
    h('div', {}, h('dt', {}, 'Actualizado'), h('dd', {}, formatDateTime(bug.updatedAt))),
    h('div', {}, h('dt', {}, 'Resuelto'), h('dd', {}, bug.resolved ? formatDateTime(bug.resolvedAt) : '—')),
  );

  const description = bug.description?.trim()
    ? h('div', { class: 'rich-text' }, renderRichText(bug.description))
    : h('p', { class: 'text-muted' }, 'Sin descripción.');

  const gallery = bug.images?.length > 0 && h('section', { class: 'detail-section' },
    h('h3', { class: 'detail-section__title' }, `Evidencias (${bug.images.length})`),
    h('ul', { class: 'thumb-grid' }, bug.images.map((img, i) => h('li', { class: 'thumb' },
      h('button', { class: 'thumb__btn', type: 'button', 'aria-label': `Ampliar ${img.name}`, onclick: () => openLightbox(bug.images, i) },
        h('img', { src: img.url, alt: img.name ?? '', loading: 'lazy', referrerpolicy: 'no-referrer' }))))),
  );

  let modal;
  const run = (fn) => () => { modal.close(); fn(bug); };

  const content = [
    h('div', { class: 'modal__body' },
      h('div', { class: 'detail-badges' }, statusBadge(bug.resolved), severityBadge(bug.severity), categoryBadge(categoryLabel),
        h('span', { class: 'badge badge--neutral' }, sprintName)),
      dates,
      h('section', { class: 'detail-section' }, h('h3', { class: 'detail-section__title' }, 'Descripción'), description),
      gallery,
    ),
    h('div', { class: 'modal__footer' },
      h('button', { class: 'btn btn--danger-ghost', type: 'button', onclick: run(onDelete) }, icon('trash'), 'Eliminar'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn btn--secondary', type: 'button', onclick: run(onEdit) }, icon('edit'), 'Editar'),
      h('button', { class: 'btn btn--primary', type: 'button', onclick: run(onToggle) },
        icon(bug.resolved ? 'refresh' : 'check'), bug.resolved ? 'Reabrir' : 'Marcar resuelto'),
    ),
  ];

  modal = openModal({ title: bug.title, content, size: 'lg' });
}
