/** Tooltip único compartido por todos los gráficos (puntero + foco de teclado). */
import { h } from '../utils/dom.js';

const OFFSET = 12;
const getEl = () => document.getElementById('chart-tooltip');

/**
 * @param {string} title
 * @param {{label: string, value: string|number, color?: string}[]} rows
 */
export function tooltipContent(title, rows) {
  return [
    h('div', { class: 'chart-tooltip__title' }, title),
    ...rows.map((row) => h('div', { class: 'chart-tooltip__row' },
      row.color && h('span', { class: 'chart-tooltip__key', style: `background:${row.color}` }),
      h('span', { class: 'chart-tooltip__value' }, String(row.value)),
      h('span', { class: 'chart-tooltip__label' }, row.label),
    )),
  ];
}

export function showTooltip(content, x, y) {
  const el = getEl();
  if (!el) return;
  el.replaceChildren(...content);
  el.hidden = false;
  const { width, height } = el.getBoundingClientRect();
  let left = x + OFFSET;
  let top = y - height - OFFSET;
  if (left + width > window.innerWidth - 8) left = x - width - OFFSET;
  if (top < 8) top = y + OFFSET;
  el.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
}

export function hideTooltip() {
  const el = getEl();
  if (el) el.hidden = true;
}

/**
 * Asocia un tooltip a un objetivo SVG. `marks` reciben .is-hover para atenuar el resto.
 */
export function bindTooltip(target, getContent, marks = []) {
  target.setAttribute('tabindex', '0');
  const on = () => marks.forEach((m) => m.classList.add('is-hover'));
  const off = () => { marks.forEach((m) => m.classList.remove('is-hover')); hideTooltip(); };

  target.addEventListener('pointermove', (e) => { on(); showTooltip(getContent(), e.clientX, e.clientY); });
  target.addEventListener('pointerdown', (e) => { on(); showTooltip(getContent(), e.clientX, e.clientY); });
  target.addEventListener('pointerleave', off);
  target.addEventListener('focus', () => {
    on();
    const r = target.getBoundingClientRect();
    showTooltip(getContent(), r.left + r.width / 2, r.top);
  });
  target.addEventListener('blur', off);
}
