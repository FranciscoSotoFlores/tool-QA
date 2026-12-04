/**
 * Adaptador remoto: Google Apps Script Web App → Google Sheets + Drive.
 *
 * Se usa POST con Content-Type text/plain para que el navegador NO envíe
 * preflight CORS (Apps Script no responde a OPTIONS). El token viaja en el
 * cuerpo, nunca en la URL.
 */
import { APP_CONFIG } from '../config.js';

export class ApiError extends Error {
  constructor(message, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

const toUploadImage = ({ name, mimeType, dataUrl }) => ({
  name,
  mimeType,
  data: dataUrl.slice(dataUrl.indexOf(',') + 1),
});

export function createRemoteAdapter({ url, token }) {
  async function call(action, payload = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), APP_CONFIG.requestTimeoutMs);
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        // appUrl: para que los correos de notificación enlacen a esta app
        body: JSON.stringify({ action, token, payload, appUrl: location.origin + location.pathname }),
        redirect: 'follow',
        signal: controller.signal,
      });
    } catch (err) {
      if (err.name === 'AbortError') throw new ApiError('El servidor tardó demasiado en responder. Inténtalo de nuevo.', 'TIMEOUT');
      throw new ApiError('No se pudo conectar con el servidor. Comprueba que tengas internet y revisa la URL de conexión en Configuración.', 'NETWORK');
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) throw new ApiError(`El servidor no pudo procesar la solicitud (código ${response.status}). Inténtalo de nuevo.`, 'HTTP');

    let body;
    try {
      body = await response.json();
    } catch {
      throw new ApiError('El servidor respondió de forma inesperada. Revisa la URL de conexión en Configuración.', 'PARSE');
    }
    if (!body.ok) throw new ApiError(body.error?.message ?? 'Ocurrió un error inesperado. Inténtalo de nuevo.', body.error?.code);
    return body.data;
  }

  const withUploads = (data) => ({ ...data, newImages: (data.newImages ?? []).map(toUploadImage) });

  return {
    mode: 'remote',
    ping: () => call('ping'),
    loadAll: () => call('bootstrap'),

    createSprint: (input) => call('sprints.create', input),
    updateSprint: (id, input) => call('sprints.update', { id, ...input }),
    deleteSprint: (id) => call('sprints.delete', { id }),

    createBug: (input) => call('bugs.create', withUploads(input)),
    updateBug: (id, patch) => call('bugs.update', { id, ...withUploads(patch) }),
    deleteBug: (id) => call('bugs.delete', { id }),

    transitionBug: (id, action, comment = '') => call('bugs.transition', { id, action, comment }),
    commentBug: (id, comment) => call('bugs.comment', { id, comment }),
    listHistory: (bugId) => call('history.list', { bugId }),
  };
}
