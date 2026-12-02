/**
 * Helpers de DOM. Todo el texto de usuario se inserta como nodos de texto
 * (nunca innerHTML) para evitar XSS.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';
const PROPERTY_KEYS = new Set(['value', 'checked', 'selected', 'indeterminate']);

export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];

function appendChildren(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
}

/**
 * Crea un elemento HTML.
 * @example h('button', { class: 'btn', onclick: fn }, 'Guardar')
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  const deferred = [];

  for (const [key, val] of Object.entries(props ?? {})) {
    if (val == null || val === false) continue;
    if (key === 'class') el.className = val;
    else if (key === 'text') el.textContent = val;
    else if (key === 'dataset') Object.assign(el.dataset, val);
    else if (key.startsWith('on') && typeof val === 'function') el.addEventListener(key.slice(2), val);
    else if (PROPERTY_KEYS.has(key)) deferred.push([key, val]);
    else el.setAttribute(key, val === true ? '' : String(val));
  }

  appendChildren(el, children);
  // value/checked se asignan tras los hijos (p. ej. <select> necesita sus <option>)
  for (const [key, val] of deferred) el[key] = val;
  return el;
}

/** Crea un elemento SVG. */
export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, val] of Object.entries(attrs ?? {})) {
    if (val == null || val === false) continue;
    el.setAttribute(key, String(val));
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

/** Icono del sprite definido en index.html. */
export function icon(name, className = 'icon') {
  const el = svg('svg', { class: className, 'aria-hidden': 'true', focusable: 'false' });
  el.append(svg('use', { href: `#i-${name}` }));
  return el;
}

export const debounce = (fn, wait = 200) => {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
};
