/**
 * Texto enriquecido mínimo y seguro para la descripción de bugs:
 *  - Líneas que empiezan con "- ", "* " o "• "  → lista con viñetas
 *  - Líneas que empiezan con "1. " o "1) "      → lista numerada
 *  - Línea vacía                                → nuevo párrafo
 * Se construye con nodos DOM + textContent (sin innerHTML).
 */
export const BULLET_RE = /^(\s*)([-*•])\s+/;
export const ORDERED_RE = /^(\s*)(\d+)([.)])\s+/;

export function renderRichText(text = '') {
  const frag = document.createDocumentFragment();
  let list = null;
  let listType = null;
  let paragraph = null;

  for (const line of String(text).split(/\r?\n/)) {
    const bullet = line.match(BULLET_RE);
    const ordered = !bullet && line.match(ORDERED_RE);

    if (bullet || ordered) {
      const type = bullet ? 'ul' : 'ol';
      paragraph = null;
      if (listType !== type) {
        list = document.createElement(type);
        if (ordered && Number(ordered[2]) !== 1) list.start = Number(ordered[2]);
        frag.append(list);
        listType = type;
      }
      const li = document.createElement('li');
      li.textContent = line.slice((bullet || ordered)[0].length);
      list.append(li);
      continue;
    }

    list = null;
    listType = null;

    if (!line.trim()) {
      paragraph = null;
      continue;
    }
    if (paragraph) paragraph.append(document.createElement('br'));
    else {
      paragraph = document.createElement('p');
      frag.append(paragraph);
    }
    paragraph.append(document.createTextNode(line));
  }
  return frag;
}

/** Versión en una línea, para extractos (los ítems de lista se separan con " · "). */
export function toPlainText(text = '') {
  return String(text)
    .split(/\r?\n/)
    .map((line) => line.replace(BULLET_RE, '').replace(ORDERED_RE, '').trim())
    .filter(Boolean)
    .join(' · ');
}
