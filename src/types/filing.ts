/**
 * Shared types for the FileSure data pipeline and rendered story.
 * The engine works on these types only; nothing here is React-specific.
 */

export type DateFormat = 'YYYY-MM-DD' | 'DD/MM/YYYY';
export type Unit = 'rupees' | 'lakhs' | 'crores';

export type FilingForm =
  | 'Incorporation'
  | 'Accounts'
  | 'Annual return'
  | 'Share allotment'
  | 'Loan registered'
  | 'Loan repaid'
  | 'Director joined'
  | 'Director left';

/** Financial years use the Indian April–March convention, e.g. "2016-17". */
export type FiscalYear = string;

export type Severity = 'check' | 'note' | 'info';

/* -------------------------------------------------------------------------- */
/* Parsing, validation and normalisation                                      */
/* -------------------------------------------------------------------------- */

export interface ParsedDate {
  iso: string;
  format: DateFormat;
}

interface RawBase {
  id: string;
  form: FilingForm;
  filed: string;
  financial_year: string | null;
  sourceIndex: number;
}

export interface RawIncorporation extends RawBase {
  form: 'Incorporation';
  financial_year: null;
  directors: string[];
  capital_inr: number;
}

export interface RawAccounts extends RawBase {
  form: 'Accounts';
  financial_year: string;
  unit: string;
  revenue: number;
  profit: number;
  note?: string;
}

export interface RawAnnualReturn extends RawBase {
  form: 'Annual return';
  financial_year: string;
  shareholders: number;
}

export interface RawShareAllotment extends RawBase {
  form: 'Share allotment';
  financial_year: null;
  shares: number;
  raised_inr: number;
}

export interface RawLoan extends RawBase {
  form: 'Loan registered' | 'Loan repaid';
  financial_year: null;
  lender: string;
  amount_inr: number;
}

export interface RawDirectorEvent extends RawBase {
  form: 'Director joined' | 'Director left';
  financial_year: null;
  name: string;
}

export type RawFiling =
  | RawIncorporation
  | RawAccounts
  | RawAnnualReturn
  | RawShareAllotment
  | RawLoan
  | RawDirectorEvent;

export type ValidationIssueCode =
  | 'missing-field'
  | 'invalid-type'
  | 'invalid-value'
  | 'invalid-date'
  | 'invalid-financial-year'
  | 'unknown-form'
  | 'unknown-unit';

export interface ValidationIssue {
  row: number;
  id?: string;
  field?: string;
  code: ValidationIssueCode;
  message: string;
}

export type ValidationResult =
  | {
      ok: false;
      error: StoryError;
    }
  | {
      ok: true;
      note: string;
      company: string;
      rows: RawFiling[];
      issues: ValidationIssue[];
      rawRowCount: number;
    };

interface FilingBase {
  id: string;
  form: FilingForm;
  /** ISO date, YYYY-MM-DD. */
  filed: string;
  filedRaw: string;
  dateFormat: DateFormat;
  financialYear: FiscalYear | null;
  sourceIndex: number;
}

export interface IncorporationFiling extends FilingBase {
  form: 'Incorporation';
  financialYear: null;
  directors: string[];
  capitalInr: number;
  capitalRaw: number;
}

export interface AccountsFiling extends FilingBase {
  form: 'Accounts';
  financialYear: FiscalYear;
  unit: Unit;
  rawUnit: string;
  revenueInr: number;
  profitInr: number;
  revenueRaw: number;
  profitRaw: number;
  note?: string;
}

export interface AnnualReturnFiling extends FilingBase {
  form: 'Annual return';
  financialYear: FiscalYear;
  shareholders: number;
}

export interface ShareAllotmentFiling extends FilingBase {
  form: 'Share allotment';
  financialYear: null;
  shares: number;
  raisedInr: number;
  raisedRaw: number;
}

export interface LoanFiling extends FilingBase {
  form: 'Loan registered' | 'Loan repaid';
  financialYear: null;
  lender: string;
  amountInr: number;
  amountRaw: number;
}

export interface DirectorEventFiling extends FilingBase {
  form: 'Director joined' | 'Director left';
  financialYear: null;
  name: string;
}

export type Filing =
  | IncorporationFiling
  | AccountsFiling
  | AnnualReturnFiling
  | ShareAllotmentFiling
  | LoanFiling
  | DirectorEventFiling;

/* -------------------------------------------------------------------------- */
/* Resolution                                                                 */
/* -------------------------------------------------------------------------- */

export interface DuplicateRow {
  sourceIndex: number;
  filedRaw: string;
  dateFormat: DateFormat;
}

export interface DuplicateGroup {
  id: string;
  keptSourceIndex: number;
  removed: DuplicateRow[];
  kept: DuplicateRow;
}

export interface AccountsYearResolution {
  financialYear: FiscalYear;
  active: AccountsFiling;
  superseded: AccountsFiling[];
}

export interface ResolvedFilings {
  /** All 18 (or N) unique filings, sorted once by filed date then source order. */
  uniqueFilings: Filing[];
  duplicateGroups: DuplicateGroup[];
  accountsByYear: Map<FiscalYear, AccountsYearResolution>;
  annualReturnsByYear: Map<FiscalYear, AnnualReturnFiling>;
  /** Source indexes of accounts that were superseded by a later filing. */
  supersededSourceIndexes: Set<number>;
}

/* -------------------------------------------------------------------------- */
/* Anomalies                                                                  */
/* -------------------------------------------------------------------------- */

export interface UnitAssumption {
  financialYear: FiscalYear;
  filingId: string;
  factor: 100;
  filedUnit: Unit;
  assumedUnit: 'crores';
  label: 'Unit assumed: crores';
  filedRevenueInr: number;
  effectiveRevenueInr: number;
  filedProfitInr: number;
  effectiveProfitInr: number;
  neighbourYears: FiscalYear[];
}

export interface RevisionRecord {
  financialYear: FiscalYear;
  activeId: string;
  supersededId: string;
  activeFiled: string;
  supersededFiled: string;
}

export interface DateFormatRecord {
  id: string;
  sourceIndex: number;
  filedRaw: string;
  filed: string;
  financialYear: FiscalYear | null;
  format: DateFormat;
}

export interface LoanOrderIssue {
  repaymentId: string;
  repaymentFiled: string;
  registrationId: string | null;
  registrationFiled: string | null;
  lender: string;
  amountInr: number;
}

export interface PartialFirstYear {
  financialYear: FiscalYear;
  incorporationFiled: string;
  incorporationId: string;
}

export interface AnomalyReport {
  years: FiscalYear[];
  horizonYear: FiscalYear | null;
  missingAccountYears: FiscalYear[];
  missingAnnualReturns: FiscalYear[];
  partialFirstYear: PartialFirstYear | null;
  unitAssumptions: Map<FiscalYear, UnitAssumption>;
  revisions: RevisionRecord[];
  dateFormatDifferences: DateFormatRecord[];
  loanOrderIssues: LoanOrderIssue[];
}

/* -------------------------------------------------------------------------- */
/* Calculation                                                                */
/* -------------------------------------------------------------------------- */

export type RevenueChange =
  | {
      kind: 'change';
      pct: number;
      direction: 'rise' | 'fall' | 'flat';
      label: string;
      dependsOnAssumption: boolean;
    }
  | {
      kind: 'not-calculated';
      label: string;
      dependsOnAssumption: false;
    };

export type ProfitChange =
  | {
      kind: 'percentage';
      pct: number;
      direction: 'rise' | 'fall' | 'flat';
      label: string;
      dependsOnAssumption: boolean;
    }
  | {
      kind: 'described';
      tone: 'improved' | 'worsened' | 'neutral';
      label: string;
      dependsOnAssumption: boolean;
    }
  | {
      kind: 'not-calculated';
      label: string;
      dependsOnAssumption: false;
    };

export interface YearFigure {
  financialYear: FiscalYear;
  shortLabel: string;
  startYear: number;
  hasAccounts: boolean;
  isHorizon: boolean;
  isPartialFirstYear: boolean;
  filingId: string | null;
  supersededFilingIds: string[];
  revenueInr: number | null;
  profitInr: number | null;
  revenueFiledInr: number | null;
  profitFiledInr: number | null;
  marginPct: number | null;
  unitAdjusted: boolean;
  revenueChange: RevenueChange | null;
  profitChange: ProfitChange | null;
}

export interface LatestRevenueKpi {
  financialYear: FiscalYear;
  amountInr: number;
  change: RevenueChange | null;
  unitAdjusted: boolean;
  unitLabel: string | null;
}

export interface LatestProfitKpi {
  financialYear: FiscalYear;
  profitInr: number;
  marginPct: number | null;
  change: ProfitChange | null;
  unitAdjusted: boolean;
  unitLabel: string | null;
}

export interface GrowthKpi {
  available: boolean;
  pct: number | null;
  baseYear: FiscalYear | null;
  endYear: FiscalYear | null;
  periods: number | null;
  spansGap: boolean;
  dependsOnAssumption: boolean;
  unavailableReason: string | null;
}

export interface MarginPoint {
  financialYear: FiscalYear;
  shortLabel: string;
  marginPct: number | null;
  unitAdjusted: boolean;
}

export type WaterfallKind = 'start' | 'change' | 'two-year' | 'end';

export interface WaterfallStep {
  key: string;
  label: string;
  caption: string;
  kind: WaterfallKind;
  /** Transparent base used to float a delta column. */
  baseLakh: number;
  /** Visible column size in lakh. */
  barLakh: number;
  deltaLakh: number | null;
  endLakh: number;
  isLoss: boolean;
  dependsOnAssumption: boolean;
  isTwoYearStep: boolean;
}

export interface RevenueMoveOver50 {
  fromYear: FiscalYear;
  toYear: FiscalYear;
  pct: number;
  direction: 'rise' | 'fall';
  dependsOnAssumption: boolean;
}

export interface LossYear {
  financialYear: FiscalYear;
  profitInr: number;
  unitAdjusted: boolean;
}

export interface CalculatedStory {
  figures: YearFigure[];
  latestRevenue: LatestRevenueKpi | null;
  latestProfit: LatestProfitKpi | null;
  revenueGrowth: GrowthKpi;
  marginPoints: MarginPoint[];
  waterfall: WaterfallStep[];
  revenueMovesOver50: RevenueMoveOver50[];
  lossYears: LossYear[];
  accountsCount: number;
  financialYearCount: number;
}

/* -------------------------------------------------------------------------- */
/* Insights and rendered story                                                */
/* -------------------------------------------------------------------------- */

export interface CheckItem {
  id: string;
  severity: Severity;
  title: string;
  what: string;
  why: string;
  handled: string;
  targetYear: FiscalYear | null;
}

export interface TimelineEvent {
  filingId: string;
  form: FilingForm;
  filed: string;
  description: string;
  flagged: boolean;
}

export interface TimelineYear {
  financialYear: FiscalYear;
  shortLabel: string;
  isPartialFirstYear: boolean;
  isHorizon: boolean;
  hasAccounts: boolean;
  account: {
    filingId: string;
    revenueInr: number;
    profitInr: number;
    revenueFiledInr: number;
    profitFiledInr: number;
    marginPct: number | null;
    unitAdjusted: boolean;
    supersededIds: string[];
    revenueChange: RevenueChange | null;
    profitChange: ProfitChange | null;
  } | null;
  annualReturn: {
    filingId: string;
    shareholders: number;
  } | null;
  events: TimelineEvent[];
  note: string | null;
}

export interface DirectorEventView {
  filingId: string;
  filed: string;
  description: string;
}

export interface PeopleStory {
  directors: {
    current: string[];
    former: Array<{ name: string; date: string; filingId: string }>;
    events: DirectorEventView[];
    basis: string;
  };
  ownership: {
    returns: Array<{ financialYear: FiscalYear; filingId: string; shareholders: number }>;
    note: string;
  };
  allotments: Array<{
    filingId: string;
    filed: string;
    shares: number;
    raisedInr: number;
    impliedPriceInr: number | null;
  }>;
  capital: {
    filingId: string;
    filed: string;
    amountInr: number;
  } | null;
  loan: {
    registrations: Array<{
      filingId: string;
      filed: string;
      lender: string;
      amountInr: number;
      hasLaterRepayment: boolean;
    }>;
    repayments: Array<{
      filingId: string;
      filed: string;
      lender: string;
      amountInr: number;
      hasEarlierMatchingRegistration: boolean;
    }>;
    note: string;
  };
}

export interface FilingRow {
  filingId: string;
  form: string;
  filed: string;
  filedRaw: string;
  financialYear: FiscalYear | null;
  status: 'Current' | 'Superseded';
  supersededBy: string | null;
  unitAdjusted: boolean;
  summary: string;
  rawFields: Array<{ label: string; value: string }>;
}

export interface DataQualityNotice {
  code: string;
  message: string;
}

export interface StoryMeta {
  rawRowCount: number;
  uniqueFilingCount: number;
  accountsCount: number;
  skippedRowCount: number;
  financialYearCount: number;
}

export interface Story {
  company: string;
  note: string;
  headline: string[];
  kpis: {
    latestRevenue: LatestRevenueKpi | null;
    latestProfit: LatestProfitKpi | null;
    revenueGrowth: GrowthKpi;
    directors: {
      count: number;
      names: string[];
      latestChange: string | null;
    };
  };
  checks: CheckItem[];
  figures: YearFigure[];
  marginPoints: MarginPoint[];
  waterfall: WaterfallStep[];
  timeline: TimelineYear[];
  people: PeopleStory;
  filings: FilingRow[];
  notices: DataQualityNotice[];
  meta: StoryMeta;
}

/* -------------------------------------------------------------------------- */
/* Errors                                                                     */
/* -------------------------------------------------------------------------- */

export type StoryErrorCode =
  | 'empty-input'
  | 'too-large'
  | 'invalid-json'
  | 'wrong-shape'
  | 'no-usable-filings'
  | 'no-accounts';

export interface StoryError {
  code: StoryErrorCode;
  title: string;
  message: string;
  details: string[];
}

export type StoryBuildResult =
  | { ok: true; story: Story }
  | { ok: false; error: StoryError };
