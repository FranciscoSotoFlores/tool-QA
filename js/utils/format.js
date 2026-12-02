/** Formato de fechas y números (locale es). */
const LOCALE = 'es';

const dateFmt = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: 'short', year: 'numeric' });
const shortDateFmt = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: 'short' });
const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
const pctFmt = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 0 });

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' → Date local (evita el desfase UTC de new Date('YYYY-MM-DD')). */
export function parseISODate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function toISODate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const todayISO = () => toISODate(new Date());
export const nowISO = () => new Date().toISOString();

export function addDays(isoDate, days) {
  const d = parseISODate(isoDate);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function daysBetween(fromISO, toISO) {
  const ms = parseISODate(toISO) - parseISODate(fromISO);
  return Math.round(ms / 86_400_000);
}

export const formatDate = (iso) => (iso ? dateFmt.format(parseISODate(iso)) : '—');
export const formatShortDate = (iso) => (iso ? shortDateFmt.format(parseISODate(iso)) : '—');
/** Timestamp ISO completo → fecha local (sin hora). */
export const formatTimestampDate = (iso) => (iso ? dateFmt.format(new Date(iso)) : '—');
export const formatDateTime =(iso) => (iso ? dateTimeFmt.format(new Date(iso)) : '—');
export const formatPercent = (ratio) => pctFmt.format(Number.isFinite(ratio) ? ratio : 0);

export const pluralize = (n, singular, plural = `${singular}s`) => `${n} ${n === 1 ? singular : plural}`;
