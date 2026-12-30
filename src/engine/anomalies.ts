import type {
  AccountsFiling,
  AnomalyReport,
  DateFormatRecord,
  Filing,
  FiscalYear,
  LoanFiling,
  LoanOrderIssue,
  PartialFirstYear,
  RevisionRecord,
  UnitAssumption,
} from '../types/filing';
import {
  fiscalYearOfDate,
  fiscalYearStart,
  formatFiscalYear,
} from './normalize';
import type { ResolvedFilings } from '../types/filing';

function timesApart(a: number, b: number): number {
  return Math.max(a / b, b / a);
}

function sortedAccountEntries(resolved: ResolvedFilings): Array<[FiscalYear, AccountsFiling]> {
  const entries: Array<[FiscalYear, AccountsFiling]> = [];
  for (const [financialYear, resolution] of resolved.accountsByYear) {
    entries.push([financialYear, resolution.active]);
  }
  entries.sort((a, b) => fiscalYearStart(a[0]) - fiscalYearStart(b[0]));
  return entries;
}

/**
 * Suspect unit rule: revenue differs from every filed neighbour by 20x or more,
 * and multiplying by 100 brings it within 3x of every neighbour.
 * Only the account rows nearest before and after in the filed series are used.
 */
function findUnitAssumptions(resolved: ResolvedFilings): Map<FiscalYear, UnitAssumption> {
  const entries = sortedAccountEntries(resolved);
  const assumptions = new Map<FiscalYear, UnitAssumption>();

  for (let i = 0; i < entries.length; i += 1) {
    const [financialYear, current] = entries[i];
    const neighbours: Array<[FiscalYear, AccountsFiling]> = [];
    if (i > 0) neighbours.push(entries[i - 1]);
    if (i < entries.length - 1) neighbours.push(entries[i + 1]);
    if (neighbours.length === 0) continue;

    const revenue = current.revenueInr;
    if (revenue <= 0) continue;
    if (neighbours.some(([, neighbour]) => neighbour.revenueInr <= 0)) continue;

    const farFromEveryNeighbour = neighbours.every(
      ([, neighbour]) => timesApart(revenue, neighbour.revenueInr) >= 20,
    );
    const scaled = revenue * 100;
    const closeAfterScaling = neighbours.every(
      ([, neighbour]) => timesApart(scaled, neighbour.revenueInr) <= 3,
    );

    if (!farFromEveryNeighbour || !closeAfterScaling) continue;

    assumptions.set(financialYear, {
      financialYear,
      filingId: current.id,
      factor: 100,
      filedUnit: current.unit,
      assumedUnit: 'crores',
      label: 'Unit assumed: crores',
      filedRevenueInr: current.revenueInr,
      effectiveRevenueInr: current.revenueInr * 100,
      filedProfitInr: current.profitInr,
      effectiveProfitInr: current.profitInr * 100,
      neighbourYears: neighbours.map(([year]) => year),
    });
  }

  return assumptions;
}

function findRevisions(resolved: ResolvedFilings): RevisionRecord[] {
  const revisions: RevisionRecord[] = [];
  for (const resolution of resolved.accountsByYear.values()) {
    for (const superseded of resolution.superseded) {
      revisions.push({
        financialYear: resolution.financialYear,
        activeId: resolution.active.id,
        supersededId: superseded.id,
        activeFiled: resolution.active.filed,
        supersededFiled: superseded.filed,
      });
    }
  }
  revisions.sort((a, b) => {
    const byYear = fiscalYearStart(a.financialYear) - fiscalYearStart(b.financialYear);
    if (byYear !== 0) return byYear;
    return a.supersededFiled < b.supersededFiled ? -1 : a.supersededFiled > b.supersededFiled ? 1 : 0;
  });
  return revisions;
}

function sameLoan(a: LoanFiling, b: LoanFiling): boolean {
  return (
    a.lender.trim().toLowerCase() === b.lender.trim().toLowerCase() && a.amountInr === b.amountInr
  );
}

function findLoanOrderIssues(resolved: ResolvedFilings): LoanOrderIssue[] {
  const loans = resolved.uniqueFilings.filter((filing): filing is LoanFiling =>
    filing.form === 'Loan registered' || filing.form === 'Loan repaid',
  );
  const registrations = loans.filter((loan) => loan.form === 'Loan registered');
  const repayments = loans.filter((loan) => loan.form === 'Loan repaid');
  const issues: LoanOrderIssue[] = [];

  for (const repayment of repayments) {
    const earlierMatch = registrations.some(
      (registration) =>
        sameLoan(registration, repayment) &&
        (registration.filed < repayment.filed ||
          (registration.filed === repayment.filed && registration.sourceIndex < repayment.sourceIndex)),
    );
    if (earlierMatch) continue;

    const anyMatch = registrations.find((registration) => sameLoan(registration, repayment));
    issues.push({
      repaymentId: repayment.id,
      repaymentFiled: repayment.filed,
      registrationId: anyMatch?.id ?? null,
      registrationFiled: anyMatch?.filed ?? null,
      lender: repayment.lender,
      amountInr: repayment.amountInr,
    });
  }

  issues.sort((a, b) => (a.repaymentFiled < b.repaymentFiled ? -1 : a.repaymentFiled > b.repaymentFiled ? 1 : 0));
  return issues;
}

/** Detect data-quality and story anomalies without changing any values. */
export function detectAnomalies(filings: Filing[], resolved: ResolvedFilings): AnomalyReport {
  const startYears = new Set<number>();

  for (const filing of resolved.uniqueFilings) {
    if (filing.financialYear) startYears.add(fiscalYearStart(filing.financialYear));
    startYears.add(fiscalYearStart(fiscalYearOfDate(filing.filed)));
  }

  const years: FiscalYear[] = [];
  if (startYears.size > 0) {
    const first = Math.min(...startYears);
    const last = Math.max(...startYears);
    for (let year = first; year <= last; year += 1) {
      years.push(formatFiscalYear(year));
    }
  }

  const horizonYear =
    years.length > 0 && !resolved.accountsByYear.has(years[years.length - 1])
      ? years[years.length - 1]
      : null;

  let latestAccountsStart = Number.NEGATIVE_INFINITY;
  for (const financialYear of resolved.accountsByYear.keys()) {
    latestAccountsStart = Math.max(latestAccountsStart, fiscalYearStart(financialYear));
  }
  const hasAccounts = Number.isFinite(latestAccountsStart);

  const missingAccountYears = hasAccounts
    ? years.filter(
        (year) =>
          fiscalYearStart(year) <= latestAccountsStart &&
          year !== horizonYear &&
          !resolved.accountsByYear.has(year),
      )
    : [];

  const missingAnnualReturns = hasAccounts
    ? years.filter(
        (year) =>
          fiscalYearStart(year) <= latestAccountsStart && !resolved.annualReturnsByYear.has(year),
      )
    : [];

  let incorporation: Filing | null = null;
  for (const filing of resolved.uniqueFilings) {
    if (filing.form !== 'Incorporation') continue;
    if (!incorporation) incorporation = filing;
  }

  let partialFirstYear: PartialFirstYear | null = null;
  if (incorporation && incorporation.form === 'Incorporation' && years.length > 0) {
    const incorporationFy = fiscalYearOfDate(incorporation.filed);
    const firstFy = years[0];
    if (incorporationFy === firstFy && incorporation.filed > `${fiscalYearStart(firstFy)}-04-01`) {
      partialFirstYear = {
        financialYear: firstFy,
        incorporationFiled: incorporation.filed,
        incorporationId: incorporation.id,
      };
    }
  }

  const dateFormatDifferences: DateFormatRecord[] = filings
    .filter((filing) => filing.dateFormat !== 'YYYY-MM-DD')
    .map((filing) => ({
      id: filing.id,
      sourceIndex: filing.sourceIndex,
      filedRaw: filing.filedRaw,
      filed: filing.filed,
      financialYear: filing.financialYear,
      format: filing.dateFormat,
    }));

  return {
    years,
    horizonYear,
    missingAccountYears,
    missingAnnualReturns,
    partialFirstYear,
    unitAssumptions: findUnitAssumptions(resolved),
    revisions: findRevisions(resolved),
    dateFormatDifferences,
    loanOrderIssues: findLoanOrderIssues(resolved),
  };
}
