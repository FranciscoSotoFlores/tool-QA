/** Diálogo de confirmación que devuelve una promesa<boolean>. */
import { h } from '../utils/dom.js';
import { openModal } from './modal.js';

export function confirmDialog({ title, message, confirmText = 'Eliminar', tone = 'danger' }) {
  return new Promise((resolve) => {
    let confirmed = false;
    const accept = h('button', { class: `btn btn--${tone}`, type: 'button' }, confirmText);
    const cancel = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Cancelar');

    const modal = openModal({
      title,
      size: 'sm',
      content: [
        h('div', { class: 'modal__body' }, h('p', { class: 'text-muted' }, message)),
        h('div', { class: 'modal__footer' }, cancel, accept),
      ],
      onClose: () => resolve(confirmed),
    });

    cancel.addEventListener('click', modal.close);
    accept.addEventListener('click', () => { confirmed = true; modal.close(); });
    cancel.focus();
  });
}
