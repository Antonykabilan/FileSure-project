import {
  formatCroresFromInr,
  formatDate,
  formatFyLabel,
  formatFyShort,
  formatLakhsFromInr,
  formatPercent,
  formatRupees,
  formatShares,
  formatSignedPercent,
} from '../lib/format';
import type {
  AccountsFiling,
  AnomalyReport,
  CalculatedStory,
  CheckItem,
  Filing,
  FilingRow,
  FiscalYear,
  LoanFiling,
  PeopleStory,
  ResolvedFilings,
  StoryMeta,
  TimelineEvent,
  TimelineYear,
  ValidationIssue,
  YearFigure,
} from '../types/filing';
import { fiscalYearOfDate, fiscalYearStart } from './normalize';

const ASSUMED_MARK = '*';

export interface InsightInput {
  company: string;
  note: string;
  rawRowCount: number;
  issues: ValidationIssue[];
  uniqueCount: number;
  normalizedFilings: Filing[];
  resolved: ResolvedFilings;
  anomalies: AnomalyReport;
  calculated: CalculatedStory;
}

export interface Insights {
  headline: string[];
  checks: CheckItem[];
  timeline: TimelineYear[];
  people: PeopleStory;
  filings: FilingRow[];
  notices: Array<{ code: string; message: string }>;
  meta: StoryMeta;
  directorsKpi: { count: number; names: string[]; latestChange: string | null };
}

function listJoin(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(items);
}

function capList(items: string[], limit = 8): string {
  if (items.length <= limit) return listJoin(items);
  return `${listJoin(items.slice(0, limit))} and ${items.length - limit} more`;
}

function moneyCompact(amountInr: number): string {
  return Math.abs(amountInr) >= 10_000_000
    ? formatCroresFromInr(amountInr)
    : formatLakhsFromInr(amountInr);
}

function figureFor(figures: YearFigure[], financialYear: FiscalYear): YearFigure | null {
  return figures.find((figure) => figure.financialYear === financialYear) ?? null;
}

function yearOfFiling(filing: Filing): FiscalYear {
  return filing.financialYear ?? fiscalYearOfDate(filing.filed);
}

function impliedPrice(shares: number, raisedInr: number): number | null {
  return shares > 0 ? raisedInr / shares : null;
}

/* -------------------------------------------------------------------------- */
/* Headline                                                                   */
/* -------------------------------------------------------------------------- */

function writeHeadline(input: InsightInput): string[] {
  const { company, resolved, anomalies, calculated } = input;
  const figures = calculated.figures;
  const withAccounts = figures.filter((figure) => figure.hasAccounts);
  const first = withAccounts[0];
  const latest = withAccounts[withAccounts.length - 1];
  const sentences: string[] = [];

  const incorporation = resolved.uniqueFilings.find((filing) => filing.form === 'Incorporation');
  if (anomalies.partialFirstYear) {
    sentences.push(
      `${company} was incorporated on ${formatDate(anomalies.partialFirstYear.incorporationFiled)}, so ${formatFyLabel(anomalies.partialFirstYear.financialYear)} is a partial first year.`,
    );
  } else if (incorporation) {
    sentences.push(
      `${company} was incorporated on ${formatDate(incorporation.filed)} and has accounts for ${calculated.accountsCount} of the ${calculated.financialYearCount} financial years on file.`,
    );
  } else {
    const span =
      first.financialYear === latest.financialYear
        ? `with figures only for ${formatFyLabel(first.financialYear)}`
        : `with figures from ${formatFyLabel(first.financialYear)} to ${formatFyLabel(latest.financialYear)}`;
    sentences.push(
      `${company} has accounts for ${calculated.accountsCount} of the ${calculated.financialYearCount} financial years on file, ${span}.`,
    );
  }

  if (first && latest && first.revenueInr !== null && latest.revenueInr !== null) {
    const caveats: string[] = [];
    const missingYears = anomalies.missingAccountYears.length;
    if (missingYears > 0) {
      caveats.push(`${missingYears} ${missingYears === 1 ? 'year' : 'years'} missing`);
    }
    if (anomalies.unitAssumptions.size > 0) {
      const assumedYears = Array.from(anomalies.unitAssumptions.values()).map((item) =>
        formatFyLabel(item.financialYear),
      );
      caveats.push(`an assumed unit for ${listJoin(assumedYears)}`);
    }
    const caveatText = caveats.length > 0 ? `, with ${listJoin(caveats)}` : '';
    sentences.push(
      `Revenue moved from ${formatLakhsFromInr(first.revenueInr)} in ${formatFyLabel(first.financialYear)} to ${formatLakhsFromInr(latest.revenueInr)} in ${formatFyLabel(latest.financialYear)}${caveatText}.`,
    );
  }

  if (latest && latest.profitInr !== null) {
    if (latest.profitInr >= 0) {
      const margin =
        latest.marginPct !== null ? `, a ${formatPercent(latest.marginPct)} margin` : '';
      sentences.push(
        `The latest year closed with a ${formatLakhsFromInr(latest.profitInr)} profit${margin}.`,
      );
    } else {
      const margin =
        latest.marginPct !== null ? `, a ${formatPercent(latest.marginPct)} margin` : '';
      sentences.push(
        `The latest year closed with a loss of ${formatLakhsFromInr(Math.abs(latest.profitInr))}${margin}.`,
      );
    }
  }

  return sentences.slice(0, 3);
}

/* -------------------------------------------------------------------------- */
/* Checks                                                                     */
/* -------------------------------------------------------------------------- */

function unitChecks(input: InsightInput): CheckItem[] {
  const { anomalies, calculated } = input;
  const checks: CheckItem[] = [];

  for (const assumption of anomalies.unitAssumptions.values()) {
    const neighbours = assumption.neighbourYears
      .map((year) => figureFor(calculated.figures, year))
      .filter((figure): figure is YearFigure => figure !== null && figure.revenueInr !== null);
    const neighbourText = listJoin(
      neighbours.map(
        (figure) => `${formatLakhsFromInr(figure.revenueInr as number)} in ${formatFyLabel(figure.financialYear)}`,
      ),
    );
    const dependentYears = calculated.figures
      .filter((figure) => {
        const change = figure.revenueChange;
        return change?.dependsOnAssumption === true;
      })
      .map((figure) => formatFyLabel(figure.financialYear));
    const cagrNote = calculated.revenueGrowth.dependsOnAssumption
      ? ` and the yearly growth figure since ${formatFyLabel(calculated.revenueGrowth.baseYear ?? assumption.financialYear)}`
      : '';
    const dependentText =
      dependentYears.length > 0
        ? `Growth for ${listJoin(dependentYears)}${cagrNote}`
        : `Any growth figure spanning this year${cagrNote}`;

    checks.push({
      id: `unit-assumption-${assumption.financialYear}`,
      severity: 'check',
      title: `${formatFyLabel(assumption.financialYear)} looks like a unit mix-up`,
      what: `${formatFyLabel(assumption.financialYear)} was filed as ${formatLakhsFromInr(assumption.filedRevenueInr, 2)} revenue and ${formatLakhsFromInr(assumption.filedProfitInr, 2)} profit. Its filed neighbours are ${neighbourText}.`,
      why: `Read literally, the year would look dozens of times smaller than the years on either side and would distort the growth figures beside it.`,
      handled: `Both figures are multiplied by 100: revenue becomes ${formatLakhsFromInr(assumption.effectiveRevenueInr)} and profit ${formatLakhsFromInr(assumption.effectiveProfitInr)}, labelled “${assumption.label}”. The filed values stay visible. ${dependentText} is marked ${ASSUMED_MARK} as depending on the assumption.`,
      targetYear: assumption.financialYear,
    });
  }

  return checks;
}

function missingAccountsChecks(input: InsightInput): CheckItem[] {
  const { anomalies } = input;
  if (anomalies.missingAccountYears.length === 0) return [];
  const years = anomalies.missingAccountYears;
  const title =
    years.length === 1
      ? `No accounts for ${formatFyLabel(years[0])}`
      : `Accounts are missing for ${years.length} years`;

  return [
    {
      id: 'missing-accounts',
      severity: 'check',
      title,
      what: `${capList(years.map(formatFyLabel))} ${years.length === 1 ? 'has' : 'have'} no accounts filing in this file.`,
      why: 'A missing year breaks any year-on-year comparison across it. Treating the year as zero, or guessing a value, would invent figures.',
      handled:
        'Each missing year stays as an empty labelled slot in the charts and timeline. Nothing is interpolated, and no yearly growth is calculated across a gap.',
      targetYear: years[0],
    },
  ];
}

function missingReturnsChecks(input: InsightInput): CheckItem[] {
  const { resolved, anomalies } = input;
  if (anomalies.missingAnnualReturns.length === 0) return [];
  const present = Array.from(resolved.annualReturnsByYear.keys()).sort(
    (a, b) => fiscalYearStart(a) - fiscalYearStart(b),
  );
  const missing = anomalies.missingAnnualReturns;
  return [
    {
      id: 'missing-annual-returns',
      severity: 'check',
      title:
        missing.length === 1
          ? `Annual return missing for ${formatFyLabel(missing[0])}`
          : `Annual returns are missing for ${missing.length} years`,
      what:
        present.length > 0
          ? `Annual returns are present for ${listJoin(present.map(formatFyLabel))}. None is present for ${capList(missing.map(formatFyLabel))}.`
          : `No annual return is present for ${capList(missing.map(formatFyLabel))}.`,
      why: 'Annual returns are the yearly filing that records the shareholder position. Without them, the filing record is incomplete and ownership changes cannot be dated.',
      handled:
        'They are listed as missing, not treated as nil returns. Shareholder counts are shown only for years that have a return.',
      targetYear: missing[0],
    },
  ];
}

function loanChecks(input: InsightInput): CheckItem[] {
  return input.anomalies.loanOrderIssues.map((issue) => {
    const amount = moneyCompact(issue.amountInr);
    const registrationText = issue.registrationFiled
      ? `The matching ${issue.lender} registration was filed later, on ${formatDate(issue.registrationFiled)}.`
      : `No matching ${issue.lender} registration appears anywhere in this file.`;
    return {
      id: `loan-order-${issue.repaymentId}`,
      severity: 'check',
      title: 'A loan repayment was filed before its registration',
      what: `A ${issue.lender} repayment of ${amount} was filed on ${formatDate(issue.repaymentFiled)} (${issue.repaymentId}). ${registrationText}`,
      why: 'On filed dates the repayment comes before the loan it matches, so the filing order cannot be relied on to describe the loan.',
      handled:
        'Both filings are shown and the gap in order is flagged. No loan status is inferred from them.',
      targetYear: fiscalYearOfDate(issue.repaymentFiled),
    };
  });
}

function horizonChecks(input: InsightInput): CheckItem[] {
  const { anomalies, resolved } = input;
  if (!anomalies.horizonYear) return [];
  const latestFiled = resolved.uniqueFilings.reduce(
    (latest, filing) => (filing.filed > latest.filed ? filing : latest),
    resolved.uniqueFilings[0],
  );
  return [
    {
      id: 'empty-horizon-year',
      severity: 'note',
      title: `Nothing is filed for ${formatFyLabel(anomalies.horizonYear)}`,
      what: `The latest filing in the file is dated ${formatDate(latestFiled.filed)}, which falls in ${formatFyLabel(anomalies.horizonYear)}. No accounts or annual return in the file covers that year.`,
      why: 'It is a gap at the end of the record, not a year with zero revenue or zero profit.',
      handled:
        'The year appears as an empty, labelled column and timeline entry. It is not counted among the missing annual returns, and no value is filled in.',
      targetYear: anomalies.horizonYear,
    },
  ];
}

function revisionChecks(input: InsightInput): CheckItem[] {
  const { anomalies, resolved } = input;
  const checks: CheckItem[] = [];

  for (const revision of anomalies.revisions) {
    const resolution = resolved.accountsByYear.get(revision.financialYear);
    if (!resolution) continue;
    for (const superseded of resolution.superseded) {
      const active = resolution.active;
      const diffRevenue = active.revenueInr - superseded.revenueInr;
      const diffProfit = active.profitInr - superseded.profitInr;
      const delta = (value: number): string =>
        value >= 0
          ? `up ${formatLakhsFromInr(value)}`
          : `down ${formatLakhsFromInr(Math.abs(value))}`;
      checks.push({
        id: `revision-${revision.financialYear}-${superseded.id}`,
        severity: 'note',
        title: `${formatFyLabel(revision.financialYear)} figures were revised`,
        what: `The earlier filing ${superseded.id} (${formatDate(superseded.filed)}) reported ${formatLakhsFromInr(superseded.revenueInr)} revenue and ${formatLakhsFromInr(superseded.profitInr)} profit. The later filing ${active.id} (${formatDate(active.filed)}) reports ${formatLakhsFromInr(active.revenueInr)} revenue and ${formatLakhsFromInr(active.profitInr)} profit.`,
        why: `Using the earlier version would put revenue ${delta(diffRevenue)} and profit ${delta(diffProfit)}.`,
        handled:
          'The later filing is used for every figure on this page. The earlier filing stays visible as superseded in the timeline and the filing list.',
        targetYear: revision.financialYear,
      });
    }
  }

  return checks;
}

function lossChecks(input: InsightInput): CheckItem[] {
  const losses = input.calculated.lossYears;
  if (losses.length === 0) return [];
  const largestLoss = losses.reduce((largest, year) =>
    Math.abs(year.profitInr) > Math.abs(largest.profitInr) ? year : largest,
  );
  const items = losses.map(
    (year) =>
      `${formatFyLabel(year.financialYear)} lost ${formatLakhsFromInr(Math.abs(year.profitInr))}${year.unitAdjusted ? ASSUMED_MARK : ''}`,
  );

  return [
    {
      id: 'loss-years',
      severity: 'note',
      title: losses.length === 1 ? `${formatFyLabel(losses[0].financialYear)} closed in a loss` : `${losses.length} years closed in a loss`,
      what: `${capList(items, 6)}.`,
      why: 'A loss means expenses exceeded revenue in that year. It is not the same as a zero profit or a missing year.',
      handled:
        'Losses are plotted below zero with a hatched mark and labelled “Loss”. No profit-growth percentage is used when either year is zero or negative; the page uses descriptions such as “Turned to profit” and “Turned to loss”.',
      targetYear: largestLoss.financialYear,
    },
  ];
}

function revenueMoveChecks(input: InsightInput): CheckItem[] {
  const moves = input.calculated.revenueMovesOver50;
  if (moves.length === 0) return [];
  const parts = moves.map((move) => {
    const from = figureFor(input.calculated.figures, move.fromYear);
    const to = figureFor(input.calculated.figures, move.toYear);
    const fromText = from && from.revenueInr !== null ? formatLakhsFromInr(from.revenueInr) : '—';
    const toText = to && to.revenueInr !== null ? formatLakhsFromInr(to.revenueInr) : '—';
    const partial = from?.isPartialFirstYear ? ', a partial first year' : '';
    return `${formatFyLabel(move.toYear)} ${formatSignedPercent(move.pct)} to ${toText} from ${fromText} in ${formatFyLabel(move.fromYear)}${partial}${move.dependsOnAssumption ? ASSUMED_MARK : ''}`;
  });

  return [
    {
      id: 'revenue-moves-over-50',
      severity: 'note',
      title: `Revenue moved more than 50% in ${moves.length} ${moves.length === 1 ? 'year' : 'years'}`,
      what: `${capList(parts, 4)}.`,
      why: 'A large jump can reflect a real change in the business, a change in what was filed, or a data issue. The filings alone do not say which.',
      handled: `The figures are used as filed. ${input.anomalies.partialFirstYear ? 'The partial first year is labelled wherever its growth appears. ' : ''}Growth that depends on an assumed unit is marked ${ASSUMED_MARK}. No cause is inferred.`,
      targetYear: moves[moves.length - 1].toYear,
    },
  ];
}

function duplicateChecks(input: InsightInput): CheckItem[] {
  const groups = input.resolved.duplicateGroups;
  if (groups.length === 0) return [];
  const filingBySource = new Map<number, Filing>();
  for (const filing of input.normalizedFilings) filingBySource.set(filing.sourceIndex, filing);

  const descriptions = groups.map((group) => {
    const variants = [group.kept, ...group.removed].map((row) => row.filedRaw);
    return `${group.id} appears ${variants.length} times (${listJoin(variants)})`;
  });
  const firstFiling = filingBySource.get(groups[0].keptSourceIndex);
  const removedCount = groups.reduce((sum, group) => sum + group.removed.length, 0);

  return [
    {
      id: 'duplicate-filings',
      severity: 'note',
      title:
        removedCount === 1
          ? 'One duplicate filing was removed'
          : `${removedCount} duplicate rows were removed`,
      what: `${capList(descriptions, 4)}. Every field matches once the filed dates are normalised.`,
      why: 'Keeping both copies would double-count the filing and inflate the row totals.',
      handled: `One copy of each is kept and the rest are dropped. The page uses ${input.uniqueCount} unique filings from ${input.rawRowCount} rows.`,
      targetYear: firstFiling ? yearOfFiling(firstFiling) : null,
    },
  ];
}

function dateFormatChecks(input: InsightInput): CheckItem[] {
  const diffs = input.anomalies.dateFormatDifferences;
  if (diffs.length === 0) return [];
  const descriptions = diffs.map(
    (item) => `${item.id} gives ${item.filedRaw} instead of YYYY-MM-DD`,
  );
  const first = diffs[0];
  return [
    {
      id: 'date-format-differences',
      severity: 'note',
      title:
        diffs.length === 1
          ? 'One filing used DD/MM/YYYY'
          : `${diffs.length} filings used DD/MM/YYYY`,
      what: `${capList(descriptions, 4)}.`,
      why: 'Day-first and year-first dates can be misread when records from different systems are combined.',
      handled: `Each day-first date is parsed as DD/MM/YYYY and read as ${formatDate(first.filed)}. Dates are displayed consistently, and the original text stays under raw values.`,
      targetYear: first.financialYear ?? fiscalYearOfDate(first.filed),
    },
  ];
}

function partialYearChecks(input: InsightInput): CheckItem[] {
  const partial = input.anomalies.partialFirstYear;
  if (!partial) return [];
  return [
    {
      id: 'partial-first-year',
      severity: 'note',
      title: `${formatFyLabel(partial.financialYear)} is a partial first year`,
      what: `${input.company} was incorporated on ${formatDate(partial.incorporationFiled)} (${partial.incorporationId}), so the first accounts cover only part of ${formatFyLabel(partial.financialYear)}.`,
      why: 'Growth measured from a short first year would compare a stub of a year with a full one and overstate the pace of the business.',
      handled:
        'The year is labelled as partial wherever it appears. The yearly growth figure since the first full year starts after it, and no cause is assumed for the size of the first year.',
      targetYear: partial.financialYear,
    },
  ];
}

function badRowChecks(input: InsightInput): CheckItem[] {
  if (input.issues.length === 0) return [];
  const rowNumbers = Array.from(new Set(input.issues.map((issue) => issue.row)));
  const messages = input.issues.map((issue) => `Row ${issue.row}: ${issue.message}`);
  return [
    {
      id: 'unreadable-rows',
      severity: 'info',
      title: `${rowNumbers.length} ${rowNumbers.length === 1 ? 'row' : 'rows'} could not be read`,
      what: capList(messages, 3),
      why: 'Skipped rows are not included in any figure. Leaving them silent could make an incomplete file look complete.',
      handled:
        'The readable rows are still shown. Fix the listed rows and load the file again to include them.',
      targetYear: null,
    },
  ];
}

function writeChecks(input: InsightInput): CheckItem[] {
  return [
    ...unitChecks(input),
    ...missingAccountsChecks(input),
    ...missingReturnsChecks(input),
    ...loanChecks(input),
    ...horizonChecks(input),
    ...revisionChecks(input),
    ...lossChecks(input),
    ...revenueMoveChecks(input),
    ...duplicateChecks(input),
    ...dateFormatChecks(input),
    ...partialYearChecks(input),
    ...badRowChecks(input),
  ];
}

/* -------------------------------------------------------------------------- */
/* Timeline                                                                   */
/* -------------------------------------------------------------------------- */

function describeEvent(
  filing: Exclude<Filing, AccountsFiling | { form: 'Annual return' }>,
): string {
  switch (filing.form) {
    case 'Incorporation':
      return `Incorporated with ${listJoin(filing.directors)}; capital at incorporation ${formatRupees(filing.capitalInr)}.`;
    case 'Share allotment': {
      const price = impliedPrice(filing.shares, filing.raisedInr);
      return `Allotted ${formatShares(filing.shares)} shares for ${moneyCompact(filing.raisedInr)}${price !== null ? ` (${formatRupees(price)} per share, implied)` : ''}.`;
    }
    case 'Loan registered':
      return `Loan registered with ${filing.lender} for ${moneyCompact(filing.amountInr)}.`;
    case 'Loan repaid':
      return `Repayment filed for ${filing.lender}, ${moneyCompact(filing.amountInr)}.`;
    case 'Director joined':
      return `${filing.name} joined the board.`;
    case 'Director left':
      return `${filing.name} left the board.`;
  }
}

function buildTimeline(input: InsightInput): TimelineYear[] {
  const { resolved, anomalies, calculated } = input;
  const flaggedIds = new Set(anomalies.loanOrderIssues.map((issue) => issue.repaymentId));

  return anomalies.years.map((financialYear) => {
    const figure = figureFor(calculated.figures, financialYear);
    const resolution = resolved.accountsByYear.get(financialYear);
    const annualReturn = resolved.annualReturnsByYear.get(financialYear);
    const events: TimelineEvent[] = [];

    for (const filing of resolved.uniqueFilings) {
      if (filing.form === 'Accounts' || filing.form === 'Annual return') continue;
      if (fiscalYearOfDate(filing.filed) !== financialYear) continue;
      events.push({
        filingId: filing.id,
        form: filing.form,
        filed: filing.filed,
        description: describeEvent(filing),
        flagged: flaggedIds.has(filing.id),
      });
    }

    const hasAccounts = Boolean(figure?.hasAccounts && figure.filingId);
    const account = hasAccounts && figure && resolution
      ? {
          filingId: figure.filingId as string,
          revenueInr: figure.revenueInr as number,
          profitInr: figure.profitInr as number,
          revenueFiledInr: figure.revenueFiledInr as number,
          profitFiledInr: figure.profitFiledInr as number,
          marginPct: figure.marginPct,
          unitAdjusted: figure.unitAdjusted,
          supersededIds: figure.supersededFilingIds,
          revenueChange: figure.revenueChange,
          profitChange: figure.profitChange,
        }
      : null;

    let note: string | null = null;
    if (figure?.unitAdjusted && figure.revenueFiledInr !== null && figure.profitFiledInr !== null) {
      note = `Unit assumed: crores. Filed as ${formatLakhsFromInr(figure.revenueFiledInr, 2)} revenue and ${formatLakhsFromInr(figure.profitFiledInr, 2)} profit.`;
    } else if (figure?.isHorizon) {
      note = 'Nothing is filed for this year in this file.';
    } else if (!hasAccounts) {
      note = 'No accounts in this file.';
    }

    return {
      financialYear,
      shortLabel: formatFyShort(financialYear),
      isPartialFirstYear: Boolean(figure?.isPartialFirstYear),
      isHorizon: Boolean(figure?.isHorizon),
      hasAccounts,
      account,
      annualReturn: annualReturn
        ? { filingId: annualReturn.id, shareholders: annualReturn.shareholders }
        : null,
      events,
      note,
    };
  });
}

/* -------------------------------------------------------------------------- */
/* People, ownership, allotment and loan                                      */
/* -------------------------------------------------------------------------- */

function buildPeople(input: InsightInput): { people: PeopleStory; directorsKpi: Insights['directorsKpi'] } {
  const { resolved } = input;
  const current: string[] = [];
  const former = new Map<string, { name: string; date: string; filingId: string }>();
  const events: PeopleStory['directors']['events'] = [];
  let latestChange: string | null = null;

  const addCurrent = (name: string): void => {
    if (!current.includes(name)) current.push(name);
    former.delete(name);
  };
  const removeCurrent = (name: string): void => {
    const index = current.indexOf(name);
    if (index >= 0) current.splice(index, 1);
  };

  for (const filing of resolved.uniqueFilings) {
    if (filing.form === 'Incorporation') {
      for (const name of filing.directors) addCurrent(name);
      events.push({
        filingId: filing.id,
        filed: filing.filed,
        description: `Initial board: ${listJoin(filing.directors)}.`,
      });
    } else if (filing.form === 'Director joined') {
      addCurrent(filing.name);
      events.push({
        filingId: filing.id,
        filed: filing.filed,
        description: `${filing.name} joined the board.`,
      });
      latestChange = `${filing.name} joined the board on ${formatDate(filing.filed)}.`;
    } else if (filing.form === 'Director left') {
      removeCurrent(filing.name);
      former.set(filing.name, { name: filing.name, date: filing.filed, filingId: filing.id });
      events.push({
        filingId: filing.id,
        filed: filing.filed,
        description: `${filing.name} left the board.`,
      });
      latestChange = `${filing.name} left the board on ${formatDate(filing.filed)}.`;
    }
  }

  const formerList = Array.from(former.values())
    .filter((person) => !current.includes(person.name))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const basis =
    current.length > 0
      ? `Board after the latest director filing: ${listJoin(current)}.`
      : events.length > 0
        ? 'No director is left on the board after the latest director filing.'
        : 'No director details appear in this file.';

  const returns = Array.from(resolved.annualReturnsByYear.entries())
    .sort((a, b) => fiscalYearStart(a[0]) - fiscalYearStart(b[0]))
    .map(([financialYear, filing]) => ({
      financialYear,
      filingId: filing.id,
      shareholders: filing.shareholders,
    }));

  let ownershipNote: string;
  if (returns.length === 0) {
    ownershipNote = 'No annual returns are present, so shareholder counts are unavailable.';
  } else {
    const byCount = new Map<number, FiscalYear[]>();
    for (const item of returns) {
      const years = byCount.get(item.shareholders) ?? [];
      years.push(item.financialYear);
      byCount.set(item.shareholders, years);
    }
    const parts: string[] = [];
    for (const [count, years] of byCount) {
      parts.push(
        `${count} ${count === 1 ? 'shareholder' : 'shareholders'} on record in ${listJoin(years.map(formatFyLabel))}`,
      );
    }
    ownershipNote = `${parts.join('; ')}. The file does not name the shareholders or say when a count changed.`;
  }

  const allotments = resolved.uniqueFilings
    .filter((filing) => filing.form === 'Share allotment')
    .map((filing) => ({
      filingId: filing.id,
      filed: filing.filed,
      shares: filing.shares,
      raisedInr: filing.raisedInr,
      impliedPriceInr: impliedPrice(filing.shares, filing.raisedInr),
    }));

  const incorporation = resolved.uniqueFilings.find((filing) => filing.form === 'Incorporation');
  const capital =
    incorporation && incorporation.form === 'Incorporation'
      ? { filingId: incorporation.id, filed: incorporation.filed, amountInr: incorporation.capitalInr }
      : null;

  const registrations = resolved.uniqueFilings
    .filter((filing): filing is LoanFiling => filing.form === 'Loan registered')
    .map((filing) => {
      const hasLaterRepayment = resolved.uniqueFilings.some(
        (other) =>
          other.form === 'Loan repaid' &&
          other.lender.trim().toLowerCase() === filing.lender.trim().toLowerCase() &&
          other.amountInr === filing.amountInr &&
          (other.filed > filing.filed ||
            (other.filed === filing.filed && other.sourceIndex > filing.sourceIndex)),
      );
      return {
        filingId: filing.id,
        filed: filing.filed,
        lender: filing.lender,
        amountInr: filing.amountInr,
        hasLaterRepayment,
      };
    });

  const repayments = resolved.uniqueFilings
    .filter((filing): filing is LoanFiling => filing.form === 'Loan repaid')
    .map((filing) => {
      const hasEarlierMatchingRegistration = resolved.uniqueFilings.some(
        (other) =>
          other.form === 'Loan registered' &&
          other.lender.trim().toLowerCase() === filing.lender.trim().toLowerCase() &&
          other.amountInr === filing.amountInr &&
          (other.filed < filing.filed ||
            (other.filed === filing.filed && other.sourceIndex < filing.sourceIndex)),
      );
      return {
        filingId: filing.id,
        filed: filing.filed,
        lender: filing.lender,
        amountInr: filing.amountInr,
        hasEarlierMatchingRegistration,
      };
    });

  let loanNote: string;
  if (input.anomalies.loanOrderIssues.length > 0) {
    loanNote =
      'A repayment was filed before the matching registration. Because the order is unreliable, no loan status is inferred.';
  } else if (registrations.length > 0 || repayments.length > 0) {
    loanNote =
      'These are filing events only. The file does not give a current loan status, so none is inferred.';
  } else {
    loanNote = 'No loan filings appear in this file.';
  }

  return {
    people: {
      directors: {
        current,
        former: formerList,
        events,
        basis,
      },
      ownership: { returns, note: ownershipNote },
      allotments,
      capital,
      loan: { registrations, repayments, note: loanNote },
    },
    directorsKpi: {
      count: current.length,
      names: current,
      latestChange,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Filing rows                                                                */
/* -------------------------------------------------------------------------- */

function rawFieldsFor(
  filing: Filing,
  unitAdjusted: boolean,
  supersededBy: string | null,
): Array<{ label: string; value: string }> {
  const fields: Array<{ label: string; value: string }> = [
    { label: 'Filing ID', value: filing.id },
    { label: 'Filed (raw)', value: `${filing.filedRaw} · ${filing.dateFormat}` },
  ];
  if (filing.filedRaw !== filing.filed) {
    fields.push({ label: 'Filed (normalised)', value: filing.filed });
  }
  fields.push({ label: 'Financial year', value: filing.financialYear ?? 'Not year-specific' });

  switch (filing.form) {
    case 'Incorporation':
      fields.push(
        { label: 'Directors', value: filing.directors.join(', ') },
        { label: 'Capital (raw)', value: formatRupees(filing.capitalRaw) },
      );
      break;
    case 'Accounts':
      fields.push(
        { label: 'Unit (raw)', value: filing.rawUnit },
        { label: 'Revenue (raw)', value: String(filing.revenueRaw) },
        { label: 'Profit (raw)', value: String(filing.profitRaw) },
      );
      if (filing.note) fields.push({ label: 'Note', value: filing.note });
      if (unitAdjusted) fields.push({ label: 'Unit handling', value: 'Unit assumed: crores (×100)' });
      if (supersededBy) fields.push({ label: 'Superseded by', value: supersededBy });
      break;
    case 'Annual return':
      fields.push({ label: 'Shareholders (raw)', value: String(filing.shareholders) });
      break;
    case 'Share allotment':
      fields.push(
        { label: 'Shares (raw)', value: String(filing.shares) },
        { label: 'Raised (raw)', value: formatRupees(filing.raisedRaw) },
      );
      break;
    case 'Loan registered':
    case 'Loan repaid':
      fields.push(
        { label: 'Lender', value: filing.lender },
        { label: 'Amount (raw)', value: formatRupees(filing.amountRaw) },
      );
      break;
    case 'Director joined':
    case 'Director left':
      fields.push({ label: 'Name', value: filing.name });
      break;
  }

  return fields;
}

function summaryFor(filing: Filing, factor: number, unitAdjusted: boolean): string {
  switch (filing.form) {
    case 'Incorporation':
      return `Incorporated with ${listJoin(filing.directors)}; capital at incorporation ${formatRupees(filing.capitalInr)}`;
    case 'Accounts': {
      const revenue = filing.revenueInr * factor;
      const profit = filing.profitInr * factor;
      return `Revenue ${formatLakhsFromInr(revenue)} · Profit ${formatLakhsFromInr(profit)}${unitAdjusted ? ` · ${ASSUMED_MARK} Unit assumed: crores` : ''}`;
    }
    case 'Annual return':
      return `${formatShares(filing.shareholders)} ${filing.shareholders === 1 ? 'shareholder' : 'shareholders'} on record`;
    case 'Share allotment':
      return `${formatShares(filing.shares)} shares allotted · ${moneyCompact(filing.raisedInr)} raised`;
    case 'Loan registered':
      return `Loan registered · ${filing.lender} · ${moneyCompact(filing.amountInr)}`;
    case 'Loan repaid':
      return `Repayment filed · ${filing.lender} · ${moneyCompact(filing.amountInr)}`;
    case 'Director joined':
      return `${filing.name} joined the board`;
    case 'Director left':
      return `${filing.name} left the board`;
  }
}

function buildFilingRows(input: InsightInput): FilingRow[] {
  const { resolved, anomalies } = input;
  const activeBySupersededSource = new Map<number, string>();
  for (const resolution of resolved.accountsByYear.values()) {
    for (const superseded of resolution.superseded) {
      activeBySupersededSource.set(superseded.sourceIndex, resolution.active.id);
    }
  }

  return [...resolved.uniqueFilings].reverse().map((filing) => {
    const supersededBy = activeBySupersededSource.get(filing.sourceIndex) ?? null;
    const assumption =
      filing.form === 'Accounts' ? anomalies.unitAssumptions.get(filing.financialYear) : undefined;
    const unitAdjusted = Boolean(assumption && assumption.filingId === filing.id);
    const factor = unitAdjusted && assumption ? assumption.factor : 1;

    return {
      filingId: filing.id,
      form: filing.form,
      filed: filing.filed,
      filedRaw: filing.filedRaw,
      financialYear: filing.financialYear,
      status: supersededBy ? 'Superseded' : 'Current',
      supersededBy,
      unitAdjusted,
      summary: summaryFor(filing, factor, unitAdjusted),
      rawFields: rawFieldsFor(filing, unitAdjusted, supersededBy),
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Entry point                                                                */
/* -------------------------------------------------------------------------- */

/** Turn computed values and anomalies into plain-language checks and display models. */
export function writeInsights(input: InsightInput): Insights {
  const peopleResult = buildPeople(input);
  const skippedRows = input.rawRowCount - input.normalizedFilings.length;
  const notices =
    skippedRows > 0
      ? [
          {
            code: 'skipped-rows',
            message: `${skippedRows} ${skippedRows === 1 ? 'row was' : 'rows were'} skipped because ${skippedRows === 1 ? 'it' : 'they'} could not be read. See Things to check for details.`,
          },
        ]
      : [];

  return {
    headline: writeHeadline(input),
    checks: writeChecks(input),
    timeline: buildTimeline(input),
    people: peopleResult.people,
    filings: buildFilingRows(input),
    notices,
    meta: {
      rawRowCount: input.rawRowCount,
      uniqueFilingCount: input.uniqueCount,
      accountsCount: input.calculated.accountsCount,
      skippedRowCount: skippedRows,
      financialYearCount: input.calculated.financialYearCount,
    },
    directorsKpi: peopleResult.directorsKpi,
  };
}
