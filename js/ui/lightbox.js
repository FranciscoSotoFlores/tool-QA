/** Visor de imágenes con navegación por teclado. */
import { h, icon } from '../utils/dom.js';
import { openModal } from './modal.js';

export function openLightbox(images, startIndex = 0) {
  if (!images.length) return;
  let index = startIndex;

  const img = h('img', { alt: '' });
  const caption = h('p', { class: 'lightbox__caption' });
  const multiple = images.length > 1;
  const prev = multiple && h('button', { class: 'lightbox__nav lightbox__nav--prev', type: 'button', 'aria-label': 'Imagen anterior', onclick: () => go(-1) }, icon('chevron-left'));
  const next = multiple && h('button', { class: 'lightbox__nav lightbox__nav--next', type: 'button', 'aria-label': 'Imagen siguiente', onclick: () => go(1) }, icon('chevron-right'));

  function render() {
    const current = images[index];
    img.src = current.url;
    img.alt = current.name || `Evidencia ${index + 1}`;
    caption.textContent = `${index + 1} / ${images.length} · ${current.name ?? ''}`;
  }
  function go(step) {
    index = (index + step + images.length) % images.length;
    render();
  }

  const modal = openModal({
    title: 'Evidencia',
    size: 'xl',
    content: [h('div', { class: 'lightbox' }, img, prev, next), caption],
  });
  if (multiple) {
    modal.dialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    });
  }
  render();
}
