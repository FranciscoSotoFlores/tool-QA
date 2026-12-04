/** Notificaciones efímeras. */
import { h, icon } from '../utils/dom.js';

const ICONS = { success: 'check', error: 'alert', info: 'alert' };

/**
 * @param {string} message
 * @param {{ type?: 'info'|'success'|'error', timeout?: number, action?: { label: string, onClick: () => void } }} [options]
 *   timeout = 0 → queda fijo hasta que se use la acción o se cierre.
 */
export function toast(message, { type = 'info', timeout = 3500, action } = {}) {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const sticky = timeout === 0;

  const dismiss = () => {
    if (!el.isConnected) return;
    el.classList.add('is-leaving');
    el.addEventListener('animationend', () => el.remove(), { once: true });
    setTimeout(() => el.remove(), 400); // respaldo si no hay animación
  };

  const el = h('div', { class: `toast toast--${type}${action || sticky ? ' toast--interactive' : ''}`, role: type === 'error' ? 'alert' : 'status' },
    icon(ICONS[type] ?? 'alert'),
    h('span', { class: 'toast__message' }, message),
    action && h('button', { class: 'toast__action', type: 'button', onclick: () => { dismiss(); action.onClick(); } }, action.label),
    sticky && h('button', { class: 'toast__close', type: 'button', 'aria-label': 'Cerrar aviso', onclick: dismiss }, icon('x')),
  );
  region.append(el);

  if (!sticky) setTimeout(dismiss, type === 'error' ? timeout * 1.6 : timeout);
}
