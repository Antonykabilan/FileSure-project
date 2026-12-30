import { UNIT_MULTIPLIER } from '../constants';
import type {
  AccountsFiling,
  AnnualReturnFiling,
  DirectorEventFiling,
  Filing,
  FiscalYear,
  IncorporationFiling,
  LoanFiling,
  ParsedDate,
  RawAccounts,
  RawAnnualReturn,
  RawDirectorEvent,
  RawFiling,
  RawIncorporation,
  RawLoan,
  RawShareAllotment,
  ShareAllotmentFiling,
  Unit,
} from '../types/filing';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const FINANCIAL_YEAR = /^(\d{4})-(\d{2})$/;

function isoFromParts(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Accept YYYY-MM-DD and DD/MM/YYYY, returning a canonical ISO date. */
export function parseFilingDate(value: string): ParsedDate | null {
  const trimmed = value.trim();

  const iso = ISO_DATE.exec(trimmed);
  if (iso) {
    const canonical = isoFromParts(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    if (!canonical) return null;
    return { iso: canonical, format: 'YYYY-MM-DD' };
  }

  const dmy = DMY_DATE.exec(trimmed);
  if (dmy) {
    const canonical = isoFromParts(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
    if (!canonical) return null;
    return { iso: canonical, format: 'DD/MM/YYYY' };
  }

  return null;
}

/** Validate "YYYY-YY" and require the second year to follow the first. */
export function parseFinancialYear(value: string): FiscalYear | null {
  const trimmed = value.trim();
  const match = FINANCIAL_YEAR.exec(trimmed);
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  if ((start + 1) % 100 !== end) return null;
  return trimmed;
}

export function normalizeUnit(value: string): Unit | null {
  const lowered = value.trim().toLowerCase();
  if (lowered === 'rupees' || lowered === 'lakhs' || lowered === 'crores') return lowered;
  return null;
}

function toWholeRupees(amount: number, unit: Unit): number {
  return Math.round(amount * UNIT_MULTIPLIER[unit]);
}

function parseDateOrThrow(filing: RawFiling): ParsedDate {
  const parsed = parseFilingDate(filing.filed);
  if (!parsed) throw new Error(`Unvalidated filing date: ${filing.filed}`);
  return parsed;
}

function parseFyOrNull(value: string | null): FiscalYear | null {
  if (value === null) return null;
  const parsed = parseFinancialYear(value);
  if (!parsed) throw new Error(`Unvalidated financial year: ${value}`);
  return parsed;
}

function normalizeIncorporation(raw: RawIncorporation): IncorporationFiling {
  const date = parseDateOrThrow(raw);
  return {
    id: raw.id,
    form: raw.form,
    filed: date.iso,
    filedRaw: raw.filed,
    dateFormat: date.format,
    financialYear: null,
    sourceIndex: raw.sourceIndex,
    directors: raw.directors.map((director) => director.trim()),
    capitalInr: Math.round(raw.capital_inr),
    capitalRaw: raw.capital_inr,
  };
}

function normalizeAccounts(raw: RawAccounts): AccountsFiling {
  const date = parseDateOrThrow(raw);
  const unit = normalizeUnit(raw.unit);
  const financialYear = parseFyOrNull(raw.financial_year);
  if (!unit || !financialYear) throw new Error('Unvalidated accounts row');
  const revenueInr = toWholeRupees(raw.revenue, unit);
  const profitInr = toWholeRupees(raw.profit, unit);
  return {
    id: raw.id,
    form: raw.form,
    filed: date.iso,
    filedRaw: raw.filed,
    dateFormat: date.format,
    financialYear,
    sourceIndex: raw.sourceIndex,
    unit,
    rawUnit: raw.unit,
    revenueInr,
    profitInr,
    revenueRaw: raw.revenue,
    profitRaw: raw.profit,
    note: raw.note?.trim() || undefined,
  };
}

function normalizeAnnualReturn(raw: RawAnnualReturn): AnnualReturnFiling {
  const date = parseDateOrThrow(raw);
  const financialYear = parseFyOrNull(raw.financial_year);
  if (!financialYear) throw new Error('Unvalidated annual return row');
  return {
    id: raw.id,
    form: raw.form,
    filed: date.iso,
    filedRaw: raw.filed,
    dateFormat: date.format,
    financialYear,
    sourceIndex: raw.sourceIndex,
    shareholders: raw.shareholders,
  };
}

function normalizeShareAllotment(raw: RawShareAllotment): ShareAllotmentFiling {
  const date = parseDateOrThrow(raw);
  return {
    id: raw.id,
    form: raw.form,
    filed: date.iso,
    filedRaw: raw.filed,
    dateFormat: date.format,
    financialYear: null,
    sourceIndex: raw.sourceIndex,
    shares: raw.shares,
    raisedInr: Math.round(raw.raised_inr),
    raisedRaw: raw.raised_inr,
  };
}

function normalizeLoan(raw: RawLoan): LoanFiling {
  const date = parseDateOrThrow(raw);
  return {
    id: raw.id,
    form: raw.form,
    filed: date.iso,
    filedRaw: raw.filed,
    dateFormat: date.format,
    financialYear: null,
    sourceIndex: raw.sourceIndex,
    lender: raw.lender.trim(),
    amountInr: Math.round(raw.amount_inr),
    amountRaw: raw.amount_inr,
  };
}

function normalizeDirectorEvent(raw: RawDirectorEvent): DirectorEventFiling {
  const date = parseDateOrThrow(raw);
  return {
    id: raw.id,
    form: raw.form,
    filed: date.iso,
    filedRaw: raw.filed,
    dateFormat: date.format,
    financialYear: null,
    sourceIndex: raw.sourceIndex,
    name: raw.name.trim(),
  };
}

/** Convert validated raw rows into canonical filings: ISO dates, units and whole rupees. */
export function normalizeFilings(rows: RawFiling[]): Filing[] {
  return rows.map((row) => {
    switch (row.form) {
      case 'Incorporation':
        return normalizeIncorporation(row);
      case 'Accounts':
        return normalizeAccounts(row);
      case 'Annual return':
        return normalizeAnnualReturn(row);
      case 'Share allotment':
        return normalizeShareAllotment(row);
      case 'Loan registered':
      case 'Loan repaid':
        return normalizeLoan(row);
      case 'Director joined':
      case 'Director left':
        return normalizeDirectorEvent(row);
    }
  });
}

export function formatFiscalYear(startYear: number): FiscalYear {
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

export function fiscalYearStart(financialYear: FiscalYear): number {
  return Number(financialYear.slice(0, 4));
}

/** Indian financial year containing an ISO date: April–March. */
export function fiscalYearOfDate(isoDate: string): FiscalYear {
  const year = Number(isoDate.slice(0, 4));
  const month = Number(isoDate.slice(5, 7));
  return formatFiscalYear(month >= 4 ? year : year - 1);
}

export function fiscalYearBounds(financialYear: FiscalYear): { start: string; end: string } {
  const startYear = fiscalYearStart(financialYear);
  return { start: `${startYear}-04-01`, end: `${startYear + 1}-03-31` };
}
