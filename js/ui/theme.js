/** Alternancia de tema claro/oscuro (respeta la preferencia del sistema por defecto). */
import { APP_CONFIG } from '../config.js';

const KEY = APP_CONFIG.storageKeys.theme;
const media = window.matchMedia('(prefers-color-scheme: dark)');

const currentTheme = () => document.documentElement.dataset.theme ?? (media.matches ? 'dark' : 'light');

function syncButton(button) {
  const dark = currentTheme() === 'dark';
  button.querySelector('use')?.setAttribute('href', dark ? '#i-sun' : '#i-moon');
  button.setAttribute('aria-label', dark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
}

export function initTheme(button) {
  syncButton(button);
  media.addEventListener('change', () => syncButton(button));
  button.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(KEY, next); } catch { /* preferencia no persistida */ }
    syncButton(button);
    document.dispatchEvent(new CustomEvent('themechange'));
  });
}
