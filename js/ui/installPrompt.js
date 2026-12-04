/**
 * Botón "Instalar app": aparece solo cuando el navegador permite instalar la PWA
 * (Chrome/Edge en PC y Android) y se oculta una vez instalada.
 * En iPhone/iPad se instala desde Safari: Compartir → Agregar a inicio.
 */
export function initInstallPrompt(button) {
  let deferred = null;
  const standalone = window.matchMedia('(display-mode: standalone)').matches;
  button.hidden = true;
  if (standalone) return;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // mostramos nuestro botón en lugar del aviso automático
    deferred = event;
    button.hidden = false;
  });

  button.addEventListener('click', async () => {
    if (!deferred) return;
    button.hidden = true;
    deferred.prompt();
    await deferred.userChoice.catch(() => null);
    deferred = null;
  });

  window.addEventListener('appinstalled', () => {
    deferred = null;
    button.hidden = true;
  });
}
