import type { FiscalYear } from '../types/filing';

const MINUS = '\u2212';

function trimTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Indian digit grouping without a currency symbol. */
export function formatNumber(value: number, maxFractionDigits = 1): string {
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: maxFractionDigits,
    minimumFractionDigits: 0,
  }).format(trimTo(value, maxFractionDigits));
}

/** Plain country currency, e.g. ₹1,00,000. */
export function formatRupees(value: number): string {
  const abs = Math.abs(Math.round(value));
  const text = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(abs);
  return value < 0 ? `${MINUS}₹${text}` : `₹${text}`;
}

/** Amount in lakh, e.g. ₹1,124.6 lakh or −₹3.1 lakh. */
export function formatLakhsFromInr(valueInr: number, maxFractionDigits = 1): string {
  const lakhs = trimTo(valueInr / 100_000, maxFractionDigits);
  const abs = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: maxFractionDigits,
    minimumFractionDigits: 0,
  }).format(Math.abs(lakhs));
  return lakhs < 0 ? `${MINUS}₹${abs} lakh` : `₹${abs} lakh`;
}

/** Amount in crore, e.g. ₹11.25 crore. */
export function formatCroresFromInr(valueInr: number, maxFractionDigits = 2): string {
  const crores = trimTo(valueInr / 10_000_000, maxFractionDigits);
  const abs = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: maxFractionDigits,
    minimumFractionDigits: 0,
  }).format(Math.abs(crores));
  return crores < 0 ? `${MINUS}₹${abs} crore` : `₹${abs} crore`;
}

/** A number already expressed in lakh, formatted with Indian grouping. */
export function formatLakhValue(lakhs: number, maxFractionDigits = 1): string {
  return formatNumber(lakhs, maxFractionDigits);
}

/** Signed percentage, e.g. +54.5% or −7.6%. */
export function formatSignedPercent(pct: number, maxFractionDigits = 1): string {
  const value = trimTo(pct, maxFractionDigits);
  const abs = Math.abs(value).toFixed(maxFractionDigits);
  if (value === 0) return `${(0).toFixed(maxFractionDigits)}%`;
  return `${value > 0 ? '+' : MINUS}${abs}%`;
}

/** Unsigned percentage with a typographic minus for negatives. */
export function formatPercent(pct: number, maxFractionDigits = 1): string {
  const value = trimTo(pct, maxFractionDigits);
  const abs = Math.abs(value).toFixed(maxFractionDigits);
  return value < 0 ? `${MINUS}${abs}%` : `${abs}%`;
}

export function formatShares(value: number): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value);
}

/** ISO date to "30 Oct 2025". UTC avoids a local-timezone day shift. */
export function formatDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** "2016-17" -> "FY17" (the year the Indian financial year ends). */
export function formatFyShort(financialYear: FiscalYear): string {
  return `FY${financialYear.slice(5, 7)}`;
}

/** "2016-17" -> "FY2016-17". */
export function formatFyLabel(financialYear: FiscalYear): string {
  return `FY${financialYear}`;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${trimTo(bytes / (1024 * 1024), 1)} MB`;
  if (bytes >= 1024) return `${trimTo(bytes / 1024, 0)} KB`;
  return `${bytes} bytes`;
}

/** Replace a leading ASCII minus with the typographic minus used on the page. */
export function withTypographicMinus(text: string): string {
  return text.replace(/^-/, MINUS);
}
