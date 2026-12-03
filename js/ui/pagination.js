/** Paginación numerada: ‹ 1 … 4 [5] 6 … 10 › */
import { h, icon } from '../utils/dom.js';

/** Páginas visibles: primera, última, la actual y sus vecinas; el resto se resume con «…». */
export function pageItems(current, total) {
  const pages = new Set([1, total, current - 1, current, current + 1]);
  // Evita un «…» que esconda una sola página: 1 … 3 4 5 → 1 2 3 4 5
  if (current === 4) pages.add(2);
  if (current === total - 3) pages.add(total - 1);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1] > 1 ? ['gap', p] : [p]));
}

/**
 * @param {{ page: number, pageCount: number, label: string }} opts
 * Los botones llevan data-page con la página destino.
 */
export function pagination({ page, pageCount, label }) {
  const arrow = (target, name, text) => h('button', {
    class: 'pagination__item', type: 'button', 'aria-label': text, title: text,
    disabled: target < 1 || target > pageCount, 'data-page': target,
  }, icon(name));

  return h('nav', { class: 'pagination', 'aria-label': label },
    arrow(page - 1, 'chevron-left', 'Página anterior'),
    ...pageItems(page, pageCount).map((p) => (p === 'gap'
      ? h('span', { class: 'pagination__gap', 'aria-hidden': 'true' }, '…')
      : h('button', {
        class: 'pagination__item', type: 'button', 'data-page': p,
        'aria-label': `Página ${p}`, 'aria-current': p === page ? 'page' : null,
      }, String(p)))),
    arrow(page + 1, 'chevron-right', 'Página siguiente'),
  );
}
