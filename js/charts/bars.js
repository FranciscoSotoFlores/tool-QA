/** Gráficos de barras en SVG puro: apiladas verticales y lista horizontal. */
import { svg } from '../utils/dom.js';
import { bindTooltip, tooltipContent } from './tooltip.js';

const GAP = 2;      // separación entre segmentos (px)
const RADIUS = 4;   // redondeo del extremo de datos

/** Escala "bonita" de enteros para el eje Y. */
function niceTicks(max) {
  if (max <= 0) return [0, 1];
  const step = max <= 5 ? 1 : Math.ceil(max / 4 / Math.pow(10, Math.floor(Math.log10(max / 4)))) * Math.pow(10, Math.floor(Math.log10(max / 4)));
  const top = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  return ticks;
}

/** Rectángulo con esquinas superiores redondeadas (extremo de datos). */
function roundedTopRect(x, y, w, h, r = RADIUS) {
  const rr = Math.min(r, w / 2, h);
  return `M${x} ${y + h}V${y + rr}a${rr} ${rr} 0 0 1 ${rr} ${-rr}H${x + w - rr}a${rr} ${rr} 0 0 1 ${rr} ${rr}V${y + h}Z`;
}

/** Rectángulo con esquinas derechas redondeadas (barra horizontal). */
function roundedRightRect(x, y, w, h, r = RADIUS) {
  const rr = Math.min(r, w, h / 2);
  return `M${x} ${y}H${x + w - rr}a${rr} ${rr} 0 0 1 ${rr} ${rr}V${y + h - rr}a${rr} ${rr} 0 0 1 ${-rr} ${rr}H${x}Z`;
}

const truncate = (text, max) => (text.length > max ? `${text.slice(0, Math.max(1, max - 1))}…` : text);

/**
 * Barras verticales apiladas.
 * @param {{categories: {label: string, values: Record<string, number>}[],
 *          series: {key: string, label: string, color: string}[], width: number, height?: number, ariaLabel: string}} opts
 */
export function stackedBarChart({ categories, series, width, height = 240, ariaLabel }) {
  const margin = { top: 20, right: 4, bottom: 28, left: 28 };
  const innerW = Math.max(60, width - margin.left - margin.right);
  const innerH = height - margin.top - margin.bottom;

  const totals = categories.map((c) => series.reduce((sum, s) => sum + (c.values[s.key] ?? 0), 0));
  const ticks = niceTicks(Math.max(...totals, 0));
  const yMax = ticks.at(-1);
  const y = (v) => margin.top + innerH - (v / yMax) * innerH;

  const band = innerW / Math.max(categories.length, 1);
  const barW = Math.min(44, Math.max(10, band * 0.6));

  const root = svg('svg', { class: 'chart-svg', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel });

  // Rejilla y eje (recesivos)
  for (const t of ticks) {
    root.append(
      svg('line', { class: t === 0 ? 'chart-baseline' : 'chart-grid-line', x1: margin.left, x2: width - margin.right, y1: y(t), y2: y(t) }),
      svg('text', { class: 'chart-tick', x: margin.left - 8, y: y(t), 'text-anchor': 'end', 'dominant-baseline': 'middle' }, t),
    );
  }

  const maxChars = Math.max(3, Math.floor(band / 7));
  categories.forEach((cat, i) => {
    const cx = margin.left + band * i + band / 2;
    const x = cx - barW / 2;
    const visible = series.filter((s) => (cat.values[s.key] ?? 0) > 0);
    const marks = [];
    let acc = 0;

    visible.forEach((s, idx) => {
      const value = cat.values[s.key];
      const yTop = y(acc + value);
      const yBottom = y(acc);
      const isTop = idx === visible.length - 1;
      const h = Math.max(1, yBottom - yTop - (isTop ? 0 : GAP));
      const yStart = isTop ? yTop : yTop + GAP;
      const mark = isTop
        ? svg('path', { class: 'mark', d: roundedTopRect(x, yStart, barW, h), style: `fill:${s.color}` })
        : svg('rect', { class: 'mark', x, y: yStart, width: barW, height: h, style: `fill:${s.color}` });
      marks.push(mark);
      root.append(mark);
      acc += value;
    });

    // Total sobre la barra (etiqueta directa selectiva)
    if (totals[i] > 0) {
      root.append(svg('text', { class: 'chart-value', x: cx, y: y(totals[i]) - 6, 'text-anchor': 'middle' }, totals[i]));
    }

    root.append(svg('text', { class: 'chart-label', x: cx, y: height - 8, 'text-anchor': 'middle' }, truncate(cat.label, maxChars)));

    // Zona de interacción mayor que la marca
    const hit = svg('rect', { class: 'hit', x: margin.left + band * i, y: margin.top, width: band, height: innerH, 'aria-label': `${cat.label}: ${totals[i]} bugs` });
    bindTooltip(hit, () => tooltipContent(cat.label, [
      ...series.map((s) => ({ label: s.label.toLowerCase(), value: cat.values[s.key] ?? 0, color: s.color })),
      { label: 'total', value: totals[i] },
    ]), marks);
    root.append(hit);
  });

  return root;
}

/**
 * Barras horizontales de una sola serie con etiqueta y valor directos.
 * @param {{items: {label: string, value: number}[], width: number, color: string, ariaLabel: string}} opts
 */
export function barListChart({ items, width, color, ariaLabel }) {
  const rowH = 32;
  const barH = 14;
  const labelW = 68;
  const valueW = 36;
  const plotW = Math.max(40, width - labelW - valueW);
  const max = Math.max(1, ...items.map((i) => i.value));
  const height = items.length * rowH;

  const root = svg('svg', { class: 'chart-svg', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': ariaLabel });
  root.append(svg('line', { class: 'chart-baseline', x1: labelW, x2: labelW, y1: 4, y2: height - 4 }));

  items.forEach((item, i) => {
    const cy = i * rowH + rowH / 2;
    const w = (item.value / max) * plotW;
    root.append(svg('text', { class: 'chart-label', x: 0, y: cy, 'dominant-baseline': 'middle' }, item.label));

    const marks = [];
    if (item.value > 0) {
      const mark = svg('path', { class: 'mark', d: roundedRightRect(labelW + 1, cy - barH / 2, Math.max(2, w - 1), barH), style: `fill:${color}` });
      marks.push(mark);
      root.append(mark);
    }
    root.append(svg('text', { class: 'chart-value', x: labelW + w + 8, y: cy, 'dominant-baseline': 'middle' }, item.value));

    const hit = svg('rect', { class: 'hit', x: 0, y: i * rowH, width, height: rowH, 'aria-label': `${item.label}: ${item.value}` });
    bindTooltip(hit, () => tooltipContent(`Severidad ${item.label.toLowerCase()}`, [{ label: 'bugs', value: item.value, color }]), marks);
    root.append(hit);
  });

  return root;
}
