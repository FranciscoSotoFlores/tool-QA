/** Sidebar como cajón lateral en pantallas pequeñas. */
export function initDrawer({ sidebar, toggle, backdrop }) {
  const mobile = window.matchMedia('(max-width: 900px)');

  const setOpen = (open) => {
    sidebar.classList.toggle('is-open', open);
    backdrop.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) sidebar.querySelector('a, button')?.focus();
  };

  toggle.addEventListener('click', () => setOpen(!sidebar.classList.contains('is-open')));
  backdrop.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar.classList.contains('is-open')) {
      setOpen(false);
      toggle.focus();
    }
  });
  // Cerrar al navegar dentro del sidebar en móvil
  sidebar.addEventListener('click', (e) => {
    if (mobile.matches && e.target.closest('a[href^="#"], [data-action]')) setOpen(false);
  });
  mobile.addEventListener('change', () => setOpen(false));

  return { close: () => setOpen(false) };
}
