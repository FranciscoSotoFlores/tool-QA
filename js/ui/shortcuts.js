/**
 * Atajos de teclado globales de una sola tecla (p. ej. "n", "/").
 * No se activan mientras se escribe, con modificadores (Ctrl/Cmd/Alt) ni con un
 * modal abierto. Esc no se registra aquí: los modales nativos y el menú lateral ya lo manejan.
 */
const isTyping = (el) =>
  el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/** @param {Record<string, () => void>} bindings tecla (en minúscula) → acción */
export function initShortcuts(bindings) {
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (isTyping(e.target) || document.querySelector('dialog[open]')) return;
    const handler = bindings[e.key.toLowerCase()];
    if (!handler) return;
    e.preventDefault();
    handler();
  });
}
