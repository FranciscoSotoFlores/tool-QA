/**
 * Repositorio: punto único de acceso a datos. Elige el adaptador según la
 * configuración (Google Sheets si hay URL + token; si no, modo local).
 */
import { createLocalAdapter } from './localAdapter.js';
import { createRemoteAdapter } from './remoteAdapter.js';
import { getSettings, isRemoteConfigured } from './settings.js';

let adapter = null;
let adapterKey = '';

export function getRepository() {
  const settings = getSettings();
  const remote = isRemoteConfigured(settings);
  const key = remote ? `${settings.apiUrl}|${settings.token}` : 'local';

  if (!adapter || key !== adapterKey) {
    adapter = remote
      ? createRemoteAdapter({ url: settings.apiUrl, token: settings.token })
      : createLocalAdapter();
    adapterKey = key;
  }
  return adapter;
}

export { createRemoteAdapter };
