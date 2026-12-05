/** Diálogo "Exportar reporte" (solo QA): período, criterio y filtros → PDF. */
import { h, icon } from '../utils/dom.js';
import { pluralize } from '../utils/format.js';
import { getSeverity, getStatus, SEVERITIES, STATUSES } from '../domain/models.js';
import {
  buildReport, filterReportBugs, REPORT_BASIS, REPORT_PRESETS, resolvePresetRange, validateReportOptions,
} from '../domain/report.js';
import { getActiveSprint } from '../core/selectors.js';
import { printReport } from '../views/reportPrint.js';
import { openModal } from './modal.js';
import { cancelButton, field, showFieldErrors, submitButton } from './formKit.js';

const option = (value, label, selected) => h('option', { value, selected: selected || null }, label);

export function openReportDialog(state) {
  const data = { sprints: state.sprints, bugs: state.bugs, catalog: state.catalog };
  const presets = REPORT_PRESETS.filter((p) => p.value !== 'sprint' || getActiveSprint(state));
  const initialPreset = presets[0].value;
  const initialRange = resolvePresetRange(initialPreset, data);

  const preset = h('select', { class: 'select', id: 'report-preset', name: 'preset' },
    presets.map((p) => option(p.value, p.label, p.value === initialPreset)));
  const from = h('input', { class: 'input', id: 'report-from', name: 'from', type: 'date', value: initialRange.from });
  const to = h('input', { class: 'input', id: 'report-to', name: 'to', type: 'date', value: initialRange.to });

  let basis = 'created';
  const basisButtons = Object.entries(REPORT_BASIS).map(([value, b]) => h('button', {
    type: 'button', class: 'segmented__item', 'aria-pressed': String(value === basis), dataset: { basis: value },
  }, b.label));
  const basisControl = h('div', { class: 'segmented report-basis', role: 'group', 'aria-label': 'Fecha que define el período' }, basisButtons);

  const sprint = h('select', { class: 'select', id: 'report-sprint', name: 'sprintId' },
    option('', 'Todos los sprints'), state.sprints.map((s) => option(s.id, s.name)));
  const status = h('select', { class: 'select', id: 'report-status', name: 'status' },
    option('', 'Todos'), STATUSES.map((s) => option(s.value, s.label)));
  const severity = h('select', { class: 'select', id: 'report-severity', name: 'severity' },
    option('', 'Todas'), [...SEVERITIES].reverse().map((s) => option(s.value, s.label)));
  const includeDescription = h('input', { type: 'checkbox', name: 'includeDescription' });

  const countText = h('span');
  const count = h('p', { class: 'report-count', role: 'status' }, icon('info'), countText);
  const submit = submitButton('Generar PDF');

  const readOptions = () => ({
    from: from.value,
    to: to.value,
    basis,
    sprintId: sprint.value,
    status: status.value,
    severity: severity.value,
  });

  /** Cuenta en vivo los bugs que entrarán, para no generar un PDF vacío por error. */
  const updateCount = () => {
    const opts = readOptions();
    const valid = !Object.keys(validateReportOptions(opts)).length;
    const n = valid ? filterReportBugs(data.bugs, opts).length : 0;
    count.classList.toggle('report-count--empty', !n);
    countText.textContent = !valid
      ? 'Revisa las fechas del período.'
      : n ? `Se incluirán ${pluralize(n, 'bug')}.` : 'No hay bugs en este período con estos filtros.';
    submit.disabled = !n;
  };

  preset.addEventListener('change', () => {
    const range = resolvePresetRange(preset.value, data);
    if (range) {
      from.value = range.from;
      to.value = range.to;
    } else {
      from.focus();
    }
    updateCount();
  });
  // Editar una fecha a mano pasa el período a "Personalizado"
  for (const input of [from, to]) {
    input.addEventListener('change', () => {
      preset.value = 'custom';
      to.min = from.value;
      updateCount();
    });
  }
  basisControl.addEventListener('click', (e) => {
    const button = e.target.closest('[data-basis]');
    if (!button) return;
    basis = button.dataset.basis;
    for (const b of basisButtons) b.setAttribute('aria-pressed', String(b === button));
    updateCount();
  });
  for (const select of [sprint, status, severity]) select.addEventListener('change', updateCount);
  to.min = from.value;

  let modal;
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'modal__body' },
      field({ label: 'Período', control: preset }),
      h('div', { class: 'form-row' },
        field({ label: 'Desde', control: from }),
        field({ label: 'Hasta', control: to }),
      ),
      h('div', { class: 'field' },
        h('span', { class: 'field__label', id: 'report-basis-label' }, 'Incluir bugs según'),
        basisControl,
        h('p', { class: 'field__hint' }, 'Reportados en el período, o resueltos en el período.'),
      ),
      h('div', { class: 'form-row form-row--3' },
        field({ label: 'Sprint', control: sprint }),
        field({ label: 'Estado', control: status }),
        field({ label: 'Severidad', control: severity }),
      ),
      h('label', { class: 'switch' },
        includeDescription, h('span', { class: 'switch__track', 'aria-hidden': 'true' }),
        'Incluir la descripción de cada bug'),
      count,
      h('p', { class: 'field__hint' }, 'Se abrirá el diálogo de impresión: en Destino elige "Guardar como PDF".'),
    ),
    h('div', { class: 'modal__footer' },
      cancelButton(() => modal.close()),
      submit,
    ),
  );
  basisControl.setAttribute('aria-labelledby', 'report-basis-label');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const opts = readOptions();
    if (showFieldErrors(form, validateReportOptions(opts))) return;

    const filters = [
      opts.sprintId && `Sprint: ${state.sprints.find((s) => s.id === opts.sprintId)?.name ?? ''}`,
      opts.status && `Estado: ${getStatus(opts.status).label}`,
      opts.severity && `Severidad: ${getSeverity(opts.severity).label}`,
    ].filter(Boolean);

    const report = buildReport(data, opts);
    modal.close();
    printReport(report, {
      catalog: data.catalog,
      author: state.me?.legacy ? '' : state.me?.name ?? '',
      filters,
      includeDescription: includeDescription.checked,
    });
  });

  modal = openModal({ title: 'Exportar reporte de bugs', content: form, size: 'md' });
  updateCount();
  preset.focus();
}
