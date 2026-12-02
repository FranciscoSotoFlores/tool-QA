/** Gráfico de dona en SVG puro. */
import { svg } from '../utils/dom.js';
import { formatPercent } from '../utils/format.js';
import { bindTooltip, tooltipContent } from './tooltip.js';

/** Sector anular desde el ángulo a0 al a1 (radianes, 0 = arriba, sentido horario). */
function annularSector(cx, cy, rOuter, rInner, a0, a1) {
  const point = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = point(rOuter, a0);
  const [x1, y1] = point(rOuter, a1);
  const [x2, y2] = point(rInner, a1);
  const [x3, y3] = point(rInner, a0);
  return `M${x0} ${y0}A${rOuter} ${rOuter} 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A${rInner} ${rInner} 0 ${large} 0 ${x3} ${y3}Z`;
}

/**
 * @param {{segments: {key: string, label: string, value: number, color: string}[],
 *          centerValue: string, centerLabel: string, ariaLabel: string, size?: number, thickness?: number}} opts
 */
export function donutChart({ segments, centerValue, centerLabel, ariaLabel, size = 176, thickness = 22 }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const c = size / 2;
  const rOuter = c;
  const rInner = c - thickness;
  const rMid = c - thickness / 2;

  const root = svg('svg', { class: 'chart-svg', viewBox: `0 0 ${size} ${size}`, width: size, height: size, role: 'img', 'aria-label': ariaLabel });
  root.append(svg('circle', { class: 'donut__track', cx: c, cy: c, r: rMid, fill: 'none', 'stroke-width': thickness }));

  const visible = segments.filter((s) => s.value > 0);
  let angle = 0;
  for (const seg of visible) {
    const sweep = (seg.value / total) * Math.PI * 2;
    const mark = visible.length === 1
      ? svg('circle', { class: 'mark', cx: c, cy: c, r: rMid, fill: 'none', 'stroke-width': thickness, style: `stroke:${seg.color}` })
      : svg('path', { class: 'mark mark-gap', d: annularSector(c, c, rOuter, rInner, angle, angle + sweep), style: `fill:${seg.color}` });
    mark.classList.add('hit');
    mark.style.cursor = 'default';
    bindTooltip(mark, () => tooltipContent(seg.label, [
      { label: `bugs · ${formatPercent(seg.value / total)}`, value: seg.value, color: seg.color },
    ]), [mark]);
    root.append(mark);
    angle += sweep;
  }

  root.append(
    svg('text', { class: 'donut__value', x: c, y: c + 4, 'text-anchor': 'middle' }, centerValue),
    svg('text', { class: 'donut__label', x: c, y: c + 22, 'text-anchor': 'middle' }, centerLabel),
  );
  return root;
}
