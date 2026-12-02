/**
 * Mejoras de edición de listas en un <textarea>:
 *  - Botones para convertir líneas en viñetas o numeradas (toggle).
 *  - Enter continúa la lista; Enter en un ítem vacío la termina.
 */
import { BULLET_RE, ORDERED_RE } from '../utils/richText.js';

const emitInput = (ta) => ta.dispatchEvent(new Event('input', { bubbles: true }));
const stripMarker = (line) => line.replace(BULLET_RE, '$1').replace(ORDERED_RE, '$1');

export function toggleList(textarea, type) {
  const { value, selectionStart, selectionEnd } = textarea;
  const start = value.lastIndexOf('\n', selectionStart - 1) + 1;
  let end = value.indexOf('\n', selectionEnd);
  if (end === -1) end = value.length;

  const lines = value.slice(start, end).split('\n');
  const marker = type === 'ul' ? BULLET_RE : ORDERED_RE;
  textarea.focus();

  if (lines.every((l) => !l.trim())) {
    textarea.setRangeText(type === 'ul' ? '- ' : '1. ', start, end, 'end');
    emitInput(textarea);
    return;
  }

  const alreadyListed = lines.every((l) => !l.trim() || marker.test(l));
  let n = 0;
  const output = lines.map((line) => {
    if (!line.trim()) return line;
    const base = stripMarker(line);
    if (alreadyListed) return base;
    n += 1;
    return type === 'ul' ? `- ${base}` : `${n}. ${base}`;
  }).join('\n');

  textarea.setRangeText(output, start, end, 'select');
  emitInput(textarea);
}

export function enableListContinuation(textarea) {
  textarea.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    const { selectionStart: pos, selectionEnd, value } = textarea;
    if (pos !== selectionEnd) return;

    const lineStart = value.lastIndexOf('\n', pos - 1) + 1;
    const line = value.slice(lineStart, pos);
    const bullet = line.match(BULLET_RE);
    const ordered = !bullet && line.match(ORDERED_RE);
    const match = bullet || ordered;
    if (!match) return;

    e.preventDefault();
    if (!line.slice(match[0].length).trim()) {
      // Ítem vacío: se termina la lista
      textarea.setRangeText('', lineStart, pos, 'end');
    } else {
      const prefix = bullet
        ? `${bullet[1]}${bullet[2]} `
        : `${ordered[1]}${Number(ordered[2]) + 1}${ordered[3]} `;
      textarea.setRangeText(`\n${prefix}`, pos, pos, 'end');
    }
    emitInput(textarea);
  });
}
