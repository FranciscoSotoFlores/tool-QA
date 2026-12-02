/**
 * Modal accesible sobre <dialog> nativo: gestiona foco, Esc y backdrop.
 * `content` debe incluir sus propias zonas .modal__body / .modal__footer.
 */
import { h, icon } from '../utils/dom.js';
import { uid } from '../utils/id.js';

export function openModal({ title, content, size = 'md', onClose } = {}) {
  const titleId = uid('modal-title');
  const dialog = h('dialog', { class: `modal modal--${size}`, 'aria-labelledby': titleId });

  const close = () => {
    if (dialog.dataset.busy === 'true') return;
    if (dialog.open) dialog.close();
  };

  const header = h('header', { class: 'modal__header' },
    h('h2', { class: 'modal__title', id: titleId }, title),
    h('button', { class: 'btn btn--icon btn--ghost', type: 'button', 'aria-label': 'Cerrar', onclick: close }, icon('x')),
  );

  dialog.append(h('div', { class: 'modal__inner' }, header, content));

  // Clic fuera del contenido (sobre el backdrop) cierra el modal
  dialog.addEventListener('mousedown', (e) => {
    if (e.target === dialog) close();
  });
  // Evita cerrar con Esc mientras se guarda
  dialog.addEventListener('cancel', (e) => {
    if (dialog.dataset.busy === 'true') e.preventDefault();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    onClose?.();
  });

  document.body.append(dialog);
  dialog.showModal();

  const setBusy = (busy) => { dialog.dataset.busy = String(busy); };
  return { dialog, close, setBusy };
}
