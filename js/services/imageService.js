/**
 * Procesa imágenes en el navegador antes de subirlas:
 * redimensiona al lado mayor configurado y las convierte a JPEG.
 * Reduce drásticamente el peso enviado a Google Drive / localStorage.
 */
import { APP_CONFIG } from '../config.js';

async function loadImage(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file);
    } catch { /* se intenta con <img> */ }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`No se pudo leer "${file.name}".`)); };
    img.src = url;
  });
}

const toJpgName = (name = 'captura') => {
  const base = name.replace(/\.[^.]+$/, '').replace(/[^\w\-]+/g, '_').slice(0, 60) || 'captura';
  return `${base}.jpg`;
};

/**
 * @param {File} file
 * @returns {Promise<{name: string, mimeType: string, dataUrl: string}>}
 */
export async function compressImage(file, options = APP_CONFIG.images) {
  const { maxSide, quality, maxInputBytes } = options;
  if (!file.type.startsWith('image/')) throw new Error(`"${file.name}" no es una imagen.`);
  if (file.size > maxInputBytes) throw new Error(`"${file.name}" supera el tamaño máximo permitido.`);

  const source = await loadImage(file);
  const width = source.naturalWidth ?? source.width;
  const height = source.naturalHeight ?? source.height;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; // fondo para PNG con transparencia
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  source.close?.();

  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const name = file.name && file.name !== 'image.png' ? file.name : `captura-${stamp}`;
  return { name: toJpgName(name), mimeType: 'image/jpeg', dataUrl: canvas.toDataURL('image/jpeg', quality) };
}
