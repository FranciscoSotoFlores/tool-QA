/**
 * Cambio de estado de un bug. Si la transición admite comentario (observación
 * del dev, motivo del rechazo…) abre un diálogo; si no, la ejecuta directamente.
 * Devuelve una promesa con el evento del historial, o null si se canceló/falló.
 */
import { h, icon } from '../utils/dom.js';
import { getStatus, LIMITS } from '../domain/models.js';
import { transitionBug } from '../core/actions.js';
import { openModal } from './modal.js';
import { cancelButton, createFormAlert, field, setSubmitting, showFieldErrors } from './formKit.js';
import { toast } from './toast.js';

/**
 * @param {object} bug
 * @param {{key: string, label: string, icon: string, tone: string, to: string, comment: string,
 *          title?: string, commentLabel?: string, placeholder?: string}} transition
 */
export function runTransition(bug, transition) {
  if (transition.comment === 'none') {
    return transitionBug(bug.id, transition.key).catch((err) => {
      toast(err.message, { type: 'error' });
      return null;
    });
  }
  return openTransitionDialog(bug, transition);
}

function openTransitionDialog(bug, transition) {
  return new Promise((resolve) => {
    let result = null;
    const required = transition.comment === 'required';
    const comment = h('textarea', {
      class: 'textarea', id: 'transition-comment', name: 'comment', rows: 4,
      maxlength: LIMITS.comment, placeholder: transition.placeholder ?? '',
    });
    const alert = createFormAlert();
    const target = getStatus(transition.to);

    let modal;
    const form = h('form', { class: 'form', novalidate: true },
      h('div', { class: 'modal__body' },
        h('p', { class: 'text-muted' }, `"${bug.title}" pasará a `, h('strong', {}, target.label), '.'),
        alert.el,
        field({ label: transition.commentLabel ?? 'Comentario', control: comment, optional: !required }),
      ),
      h('div', { class: 'modal__footer' },
        cancelButton(() => modal.close()),
        h('button', { class: `btn btn--${transition.tone === 'danger-ghost' ? 'danger' : 'primary'}`, type: 'submit' },
          icon(transition.icon), transition.label),
      ),
    );

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      alert.hide();
      const text = comment.value.trim();
      if (showFieldErrors(form, required && !text ? { comment: 'Este campo es obligatorio.' } : {})) return;

      setSubmitting(form, modal, true);
      try {
        result = await transitionBug(bug.id, transition.key, text);
        setSubmitting(form, modal, false);
        modal.close();
      } catch (err) {
        setSubmitting(form, modal, false);
        alert.show(err.message);
      }
    });

    modal = openModal({
      title: transition.title ?? transition.label,
      content: form,
      onClose: () => resolve(result),
    });
    comment.focus();
  });
}
