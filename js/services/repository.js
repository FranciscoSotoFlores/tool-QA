/**
 * Repositorio: punto único de acceso a datos.
 * La única fuente de datos es Google Sheets (vía Apps Script).
 */
import { createRemoteAdapter } from './remoteAdapter.js';
import { getSettings, isRemoteConfigured } from './settings.js';

export class NotConfiguredError extends Error {
  constructor() {
    super('Conecta la app con Google Sheets en ⚙ Configuración.');
    this.name = 'NotConfiguredError';
    this.code = 'NOT_CONFIGURED';
  }
}

let adapter = null;
let adapterKey = '';

export function getRepository() {
  const settings = getSettings();
  if (!isRemoteConfigured(settings)) throw new NotConfiguredError();

  const key = `${settings.apiUrl}|${settings.token}`;
  if (!adapter || key !== adapterKey) {
    adapter = createRemoteAdapter({ url: settings.apiUrl, token: settings.token });
    adapterKey = key;
  }
  return adapter;
}

export { createRemoteAdapter };
