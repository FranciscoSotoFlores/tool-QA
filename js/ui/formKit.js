/** Utilidades compartidas por los formularios. */
import { h, icon } from '../utils/dom.js';

/** Campo con etiqueta, ayuda y mensaje de error enlazados por ARIA. */
export function field({ label, control, hint, optional = false }) {
  const id = control.id;
  const hintId = hint ? `${id}-hint` : null;
  const errorId = `${id}-error`;
  control.setAttribute('aria-describedby', [hintId, errorId].filter(Boolean).join(' '));

  return h('div', { class: 'field', dataset: { field: control.name } },
    h('label', { class: 'field__label', for: id }, label, optional && h('span', { class: 'field__optional' }, ' (opcional)')),
    control,
    hint && h('p', { class: 'field__hint', id: hintId }, hint),
    h('p', { class: 'field__error', id: errorId, hidden: true }),
  );
}

/** Pinta errores por campo; devuelve true si hay errores. */
export function showFieldErrors(form, errors) {
  let first = null;
  for (const wrapper of form.querySelectorAll('.field[data-field]')) {
    const name = wrapper.dataset.field;
    const message = errors[name];
    const errorEl = wrapper.querySelector('.field__error');
    const control = form.elements.namedItem(name);
    errorEl.hidden = !message;
    errorEl.textContent = message ?? '';
    control?.setAttribute('aria-invalid', String(Boolean(message)));
    if (message && !first) first = control;
  }
  first?.focus();
  return Boolean(first);
}

/** Alerta general del formulario (errores de red/servidor). */
export function createFormAlert() {
  const text = h('span');
  const el = h('div', { class: 'form-alert', role: 'alert', hidden: true }, icon('alert'), text);
  return {
    el,
    show(message) { text.textContent = message; el.hidden = false; },
    hide() { el.hidden = true; },
  };
}

/** Bloquea el formulario mientras se envía. */
export function setSubmitting(form, modal, submitting) {
  const submit = form.querySelector('[type="submit"]');
  submit?.classList.toggle('is-loading', submitting);
  for (const el of form.querySelectorAll('button, input, select, textarea')) el.disabled = submitting;
  modal.setBusy(submitting);
}

export const submitButton = (label) => h('button', { class: 'btn btn--primary', type: 'submit' }, label);
export const cancelButton = (onClick) => h('button', { class: 'btn btn--ghost', type: 'button', onclick: onClick }, 'Cancelar');
