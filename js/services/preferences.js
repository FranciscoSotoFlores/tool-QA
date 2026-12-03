/**
 * Preferencias de interfaz guardadas solo en este navegador (p. ej. lista o tablero).
 * Si el almacenamiento no está disponible (modo privado, bloqueado) se usa el valor por defecto.
 */
import { APP_CONFIG } from '../config.js';

const KEY = APP_CONFIG.storageKeys.preferences;

function readAll() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/** Devuelve la preferencia si es uno de los valores permitidos; si no, el valor por defecto. */
export function getPreference(name, allowed, fallback) {
  const value = readAll()[name];
  return allowed.includes(value) ? value : fallback;
}

export function setPreference(name, value) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [name]: value }));
  } catch { /* preferencia no persistida: no es crítico */ }
}
