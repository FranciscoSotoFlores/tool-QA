/** Formulario de creación/edición de bug. */
import { h, icon } from '../utils/dom.js';
import { DEFAULT_SEVERITY, LIMITS, SEVERITIES, validateBug } from '../domain/models.js';
import { saveBug } from '../core/actions.js';
import { openModal } from './modal.js';
import { cancelButton, createFormAlert, field, setSubmitting, showFieldErrors, submitButton } from './formKit.js';
import { createImagePicker } from './imagePicker.js';
import { enableListContinuation, toggleList } from './listEditor.js';

function descriptionEditor(value) {
  const textarea = h('textarea', {
    class: 'textarea', id: 'bug-description', name: 'description', rows: 7,
    maxlength: LIMITS.bugDescription,
    placeholder: 'Pasos para reproducir, resultado esperado, resultado actual…\n\n- Usa guiones para viñetas\n1. O números para pasos',
    value,
  });
  enableListContinuation(textarea);

  const tool = (iconName, label, type) => h('button', {
    class: 'btn btn--ghost btn--icon btn--sm', type: 'button', 'aria-label': label, title: label,
    onclick: () => toggleList(textarea, type),
  }, icon(iconName));

  const editor = h('div', { class: 'editor' },
    h('div', { class: 'editor__toolbar', role: 'toolbar', 'aria-label': 'Formato de la descripción' },
      tool('list', 'Lista con viñetas', 'ul'),
      tool('list-ordered', 'Lista numerada', 'ol'),
    ),
  );
  return { textarea, editor };
}

export function openBugForm({ sprintId, bug = null }) {
  const isEdit = Boolean(bug);

  const title = h('input', { class: 'input', id: 'bug-title', name: 'title', maxlength: LIMITS.bugTitle, placeholder: 'Ej. El botón "Guardar" no responde en Safari', autocomplete: 'off', value: bug?.title ?? '' });
  const severity = h('select', { class: 'select', id: 'bug-severity', name: 'severity', value: bug?.severity ?? DEFAULT_SEVERITY },
    SEVERITIES.map((s) => h('option', { value: s.value }, s.label)));
  const { textarea, editor } = descriptionEditor(bug?.description ?? '');
  const picker = createImagePicker({ existing: bug?.images ?? [] });
  const alert = createFormAlert();

  // El estado "resuelto" solo se edita en bugs existentes: un bug nuevo nace pendiente.
  const resolved = isEdit && h('label', { class: 'switch' },
    h('input', { type: 'checkbox', name: 'resolved', checked: bug.resolved }),
    h('span', { class: 'switch__track', 'aria-hidden': 'true' }),
    h('span', {}, 'Marcar como resuelto'),
  );

  // field() enlaza label/aria con el textarea; luego se envuelve en el editor
  const descriptionField = field({
    label: 'Descripción / observaciones',
    control: textarea,
    hint: 'Escribe texto libre o listas (“- ” viñetas, “1. ” pasos). Enter continúa la lista.',
    optional: true,
  });
  textarea.replaceWith(editor);
  editor.append(textarea);

  let modal;
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'modal__body' },
      alert.el,
      field({ label: 'Título', control: title }),
      field({ label: 'Severidad', control: severity }),
      descriptionField,
      h('div', { class: 'field' },
        h('span', { class: 'field__label' }, 'Evidencias', h('span', { class: 'field__optional' }, ' (opcional)')),
        picker.element,
      ),
      resolved,
    ),
    h('div', { class: 'modal__footer' },
      cancelButton(() => modal.close()),
      submitButton(isEdit ? 'Guardar cambios' : 'Reportar bug'),
    ),
  );

  form.addEventListener('paste', picker.handlePaste);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alert.hide();
    if (picker.isProcessing()) {
      alert.show('Espera a que terminen de procesarse las imágenes.');
      return;
    }

    const data = {
      title: title.value,
      description: textarea.value,
      severity: severity.value,
    };
    if (showFieldErrors(form, validateBug(data))) return;

    const images = picker.getValue();
    const payload = isEdit
      ? { ...data, resolved: form.elements.resolved.checked, ...images }
      : { ...data, sprintId, newImages: images.newImages };

    setSubmitting(form, modal, true);
    try {
      await saveBug(bug?.id, payload);
      setSubmitting(form, modal, false);
      modal.close();
    } catch (err) {
      setSubmitting(form, modal, false);
      alert.show(err.message);
    }
  });

  modal = openModal({ title: isEdit ? 'Editar bug' : 'Reportar bug', content: form, size: 'lg' });
  title.focus();
}
