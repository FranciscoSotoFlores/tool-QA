/**
 * Diálogo de confirmación. Devuelve una promesa<boolean>.
 *
 * Si se pasa `onConfirm` (async), el diálogo NO se cierra al confirmar:
 * muestra el progreso ("Eliminando…"), bloquea el cierre mientras la operación
 * está en curso y solo se cierra cuando termina. Si falla, muestra el error
 * dentro del diálogo y permite reintentar o cancelar.
 */
import { h } from '../utils/dom.js';
import { openModal } from './modal.js';
import { createFormAlert } from './formKit.js';

export function confirmDialog({
  title,
  message,
  confirmText = 'Eliminar',
  busyText = 'Eliminando…',
  busyMessage = 'Esto puede tardar unos segundos. No cierres la página.',
  tone = 'danger',
  onConfirm,
}) {
  return new Promise((resolve) => {
    let confirmed = false;

    const accept = h('button', { class: `btn btn--${tone}`, type: 'button' }, confirmText);
    const cancel = h('button', { class: 'btn btn--ghost', type: 'button' }, 'Cancelar');
    const alert = createFormAlert();
    const messageEl = h('p', { class: 'text-muted' }, message);
    const progress = h('div', { class: 'confirm-progress', role: 'status', hidden: true },
      h('span', { class: 'spinner', 'aria-hidden': 'true' }),
      h('div', {},
        h('p', { class: 'confirm-progress__title' }, busyText),
        h('p', { class: 'confirm-progress__text' }, busyMessage)),
    );

    const modal = openModal({
      title,
      size: 'sm',
      content: [
        h('div', { class: 'modal__body' }, messageEl, progress, alert.el),
        h('div', { class: 'modal__footer' }, cancel, accept),
      ],
      onClose: () => resolve(confirmed),
    });

    function setBusy(busy) {
      modal.setBusy(busy);
      accept.disabled = busy;
      cancel.disabled = busy;
      accept.textContent = busy ? busyText : confirmText;
      messageEl.hidden = busy;
      progress.hidden = !busy;
    }

    cancel.addEventListener('click', modal.close);
    accept.addEventListener('click', async () => {
      if (!onConfirm) {
        confirmed = true;
        modal.close();
        return;
      }
      alert.hide();
      setBusy(true);
      try {
        await onConfirm();
        confirmed = true;
        setBusy(false);
        modal.close();
      } catch (err) {
        setBusy(false);
        accept.textContent = 'Reintentar';
        alert.show(err.message);
      }
    });

    cancel.focus();
  });
}
