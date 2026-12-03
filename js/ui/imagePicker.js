/**
 * Selector de imágenes de evidencia: botón, arrastrar/soltar y pegar (Ctrl+V).
 * Mantiene las imágenes existentes (edición) y las nuevas ya comprimidas.
 */
import { h, icon } from '../utils/dom.js';
import { uid } from '../utils/id.js';
import { compressImage } from '../services/imageService.js';
import { LIMITS } from '../domain/models.js';
import { toast } from './toast.js';
import { openLightbox } from './lightbox.js';

/** Imágenes del portapapeles: `files` o, en algunos navegadores, solo `items`. */
function clipboardImages(data) {
  if (!data) return [];
  const files = [...data.files].filter((f) => f.type.startsWith('image/'));
  if (files.length) return files;
  return [...data.items]
    .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
    .map((item) => item.getAsFile())
    .filter(Boolean);
}

export function createImagePicker({ existing = [], max = LIMITS.imagesPerBug } = {}) {
  let kept = [...existing];
  let added = [];
  let processing = 0;

  const inputId = uid('files');
  const input = h('input', { id: inputId, type: 'file', accept: 'image/*', multiple: true, class: 'sr-only' });
  const dropzone = h('label', { class: 'dropzone', for: inputId },
    icon('upload'),
    h('span', {}, h('strong', {}, 'Adjuntar imágenes'), ', arrastra o pega (Ctrl+V)'),
    h('span', { class: 'dropzone__hint' }, `Hasta ${max} imágenes · se optimizan automáticamente`),
  );
  const status = h('p', { class: 'field__hint', 'aria-live': 'polite' });
  const grid = h('ul', { class: 'thumb-grid' });

  const all = () => [...kept, ...added];

  function thumb(image, onRemove) {
    const index = all().indexOf(image);
    return h('li', { class: 'thumb' },
      h('button', { class: 'thumb__btn', type: 'button', 'aria-label': `Ver ${image.name}`, onclick: () => openLightbox(all(), index) },
        h('img', { src: image.url ?? image.dataUrl, alt: '', loading: 'lazy' })),
      h('button', { class: 'thumb__remove', type: 'button', 'aria-label': `Quitar ${image.name}`, onclick: onRemove }, icon('x')),
    );
  }

  function render() {
    grid.replaceChildren(
      ...kept.map((img) => thumb(img, () => { kept = kept.filter((k) => k !== img); render(); })),
      ...added.map((img) => thumb(img, () => { added = added.filter((a) => a !== img); render(); })),
    );
    const count = kept.length + added.length;
    status.textContent = processing
      ? `Procesando ${processing} imagen(es)…`
      : count ? `${count} de ${max} imágenes` : '';
  }

  async function addFiles(fileList) {
    const files = [...fileList].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    const room = max - kept.length - added.length - processing;
    if (room <= 0) {
      toast(`Máximo ${max} imágenes por bug.`, { type: 'error' });
      return;
    }
    const batch = files.slice(0, room);
    if (files.length > room) toast(`Solo se agregaron ${room} imagen(es); el máximo es ${max}.`, { type: 'error' });

    processing += batch.length;
    render();
    const results = await Promise.allSettled(batch.map((file) => compressImage(file)));
    processing -= batch.length;
    for (const result of results) {
      if (result.status === 'fulfilled') added.push({ ...result.value, url: result.value.dataUrl, key: uid() });
      else toast(result.reason?.message ?? 'No se pudo procesar una imagen.', { type: 'error' });
    }
    render();
  }

  input.addEventListener('change', () => {
    addFiles(input.files);
    input.value = '';
  });
  dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('is-dragover'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    addFiles(e.dataTransfer.files);
  });

  render();

  return {
    element: h('div', { class: 'image-picker field' }, input, dropzone, status, grid),
    /**
     * Para el evento paste del modal: agrega las imágenes del portapapeles (capturas
     * de pantalla o imágenes copiadas). Si solo hay texto, no interfiere con el pegado normal.
     */
    handlePaste(e) {
      const files = clipboardImages(e.clipboardData);
      if (files.length) {
        e.preventDefault();
        addFiles(files);
      }
    },
    isProcessing: () => processing > 0,
    getValue: () => ({
      keepImageIds: kept.map((img) => img.id),
      newImages: added.map(({ name, mimeType, dataUrl }) => ({ name, mimeType, dataUrl })),
    }),
  };
}
