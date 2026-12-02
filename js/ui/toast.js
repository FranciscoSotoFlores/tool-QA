/** Notificaciones efímeras. */
import { h, icon } from '../utils/dom.js';

const ICONS = { success: 'check', error: 'alert', info: 'alert' };

export function toast(message, { type = 'info', timeout = 3500 } = {}) {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const el = h('div', { class: `toast toast--${type}`, role: type === 'error' ? 'alert' : 'status' },
    icon(ICONS[type] ?? 'alert'),
    h('span', {}, message),
  );
  region.append(el);

  const remove = () => el.remove();
  setTimeout(() => {
    el.classList.add('is-leaving');
    el.addEventListener('animationend', remove, { once: true });
    setTimeout(remove, 400); // respaldo si no hay animación
  }, type === 'error' ? timeout * 1.6 : timeout);
}
