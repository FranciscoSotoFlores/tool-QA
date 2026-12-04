/** Leyenda y tabla de datos accesible para los gráficos. */
import { h } from '../utils/dom.js';

/** @param {{label: string, color: string, value?: string|number}[]} items */
export function legend(items, { stacked = false } = {}) {
  return h('ul', { class: `legend${stacked ? ' legend--stack' : ''}` },
    items.map((item) => h('li', { class: 'legend__item' },
      h('span', { class: 'legend__swatch', style: `background:${item.color}`, 'aria-hidden': 'true' }),
      h('span', {}, item.label),
      item.value != null && h('span', { class: 'legend__value' }, item.value),
    )),
  );
}

/** Tabla plegable con los datos del gráfico (alternativa a leer colores). */
export function dataTable(headers, rows, { summary = 'Ver datos' } = {}) {
  return h('details', { class: 'chart-data' },
    h('summary', {}, summary),
    h('table', { class: 'data-table' },
      h('thead', {}, h('tr', {}, headers.map((th) => h('th', { scope: 'col' }, th)))),
      h('tbody', {}, rows.map((row) => h('tr', {}, row.map((cell) => h('td', {}, cell))))),
    ),
  );
}
