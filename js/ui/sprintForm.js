/** Formulario de creación/edición de sprint. */
import { h } from '../utils/dom.js';
import { addDays, todayISO } from '../utils/format.js';
import { LIMITS, validateSprint } from '../domain/models.js';
import { saveSprint } from '../core/actions.js';
import { openModal } from './modal.js';
import { cancelButton, createFormAlert, field, setSubmitting, showFieldErrors, submitButton } from './formKit.js';

export function openSprintForm(sprint = null) {
  const isEdit = Boolean(sprint);
  const start = sprint?.startDate ?? todayISO();
  const end = sprint?.endDate ?? addDays(start, 13);

  const name = h('input', { class: 'input', id: 'sprint-name', name: 'name', maxlength: LIMITS.sprintName, placeholder: 'Ej. Sprint 5', autocomplete: 'off', value: sprint?.name ?? '' });
  const startDate = h('input', { class: 'input', id: 'sprint-start', name: 'startDate', type: 'date', value: start });
  const endDate = h('input', { class: 'input', id: 'sprint-end', name: 'endDate', type: 'date', value: end });
  const alert = createFormAlert();

  // Mantiene coherente la fecha mínima de fin
  const syncMin = () => { endDate.min = startDate.value; };
  startDate.addEventListener('change', syncMin);
  syncMin();

  let modal;
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'modal__body' },
      alert.el,
      field({ label: 'Nombre del sprint', control: name }),
      h('div', { class: 'form-row' },
        field({ label: 'Fecha de inicio', control: startDate }),
        field({ label: 'Fecha de finalización', control: endDate }),
      ),
    ),
    h('div', { class: 'modal__footer' },
      cancelButton(() => modal.close()),
      submitButton(isEdit ? 'Guardar cambios' : 'Crear sprint'),
    ),
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alert.hide();
    const data = Object.fromEntries(new FormData(form));
    if (showFieldErrors(form, validateSprint(data))) return;

    setSubmitting(form, modal, true);
    try {
      await saveSprint(sprint?.id, data);
      setSubmitting(form, modal, false);
      modal.close();
    } catch (err) {
      setSubmitting(form, modal, false);
      alert.show(err.message);
    }
  });

  modal = openModal({ title: isEdit ? 'Editar sprint' : 'Nuevo sprint', content: form, size: 'sm' });
  name.focus();
}
