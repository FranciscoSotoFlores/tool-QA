/** Preferencias de conexión, guardadas solo en este navegador. */
import { APP_CONFIG } from '../config.js';

const KEY = APP_CONFIG.storageKeys.settings;
const DEFAULTS = Object.freeze({ apiUrl: APP_CONFIG.defaultApiUrl, token: '' });

export function getSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings({ apiUrl = '', token = '' }) {
  const value = { apiUrl: apiUrl.trim(), token: token.trim() };
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    throw new Error('No se pudo guardar la configuración en este navegador.');
  }
  return value;
}

export const isRemoteConfigured = (settings = getSettings()) => Boolean(settings.apiUrl && settings.token);
