import { DEFAULT_FICTIONAL_NOTE } from '../constants';
import type {
  FilingForm,
  RawAccounts,
  RawAnnualReturn,
  RawDirectorEvent,
  RawFiling,
  RawIncorporation,
  RawLoan,
  RawShareAllotment,
  StoryError,
  ValidationIssue,
  ValidationIssueCode,
  ValidationResult,
} from '../types/filing';
import { normalizeUnit, parseFilingDate, parseFinancialYear } from './normalize';

const KNOWN_FORMS: FilingForm[] = [
  'Incorporation',
  'Accounts',
  'Annual return',
  'Share allotment',
  'Loan registered',
  'Loan repaid',
  'Director joined',
  'Director left',
];

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isKnownForm(value: string): value is FilingForm {
  return (KNOWN_FORMS as string[]).includes(value);
}

function wrongShape(details: string[]): { ok: false; error: StoryError } {
  return {
    ok: false,
    error: {
      code: 'wrong-shape',
      title: 'That file is not in the expected shape',
      message: 'The JSON parsed, but it does not look like a filings file.',
      details,
    },
  };
}

function addIssue(
  issues: ValidationIssue[],
  row: number,
  id: string | undefined,
  field: string,
  code: ValidationIssueCode,
  message: string,
): void {
  const issue: ValidationIssue = { row, code, field, message };
  if (id !== undefined) issue.id = id;
  issues.push(issue);
}

function readString(
  obj: JsonObject,
  field: string,
  row: number,
  id: string | undefined,
  issues: ValidationIssue[],
): string | null {
  const value = obj[field];
  if (value === undefined || value === null) {
    addIssue(issues, row, id, field, 'missing-field', `"${field}" is missing.`);
    return null;
  }
  if (typeof value !== 'string') {
    addIssue(issues, row, id, field, 'invalid-type', `"${field}" must be text.`);
    return null;
  }
  if (!value.trim()) {
    addIssue(issues, row, id, field, 'invalid-value', `"${field}" cannot be empty.`);
    return null;
  }
  return value.trim();
}

function readNumber(
  obj: JsonObject,
  field: string,
  row: number,
  id: string | undefined,
  issues: ValidationIssue[],
): number | null {
  const value = obj[field];
  if (value === undefined || value === null) {
    addIssue(issues, row, id, field, 'missing-field', `"${field}" is missing.`);
    return null;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    addIssue(issues, row, id, field, 'invalid-type', `"${field}" must be a finite number.`);
    return null;
  }
  return value;
}

function readRequiredFinancialYear(
  obj: JsonObject,
  row: number,
  id: string | undefined,
  issues: ValidationIssue[],
): string | null {
  const value = obj.financial_year;
  if (value === undefined || value === null) {
    addIssue(issues, row, id, 'financial_year', 'missing-field', '"financial_year" is missing.');
    return null;
  }
  if (typeof value !== 'string') {
    addIssue(issues, row, id, 'financial_year', 'invalid-type', '"financial_year" must be text.');
    return null;
  }
  const parsed = parseFinancialYear(value);
  if (!parsed) {
    addIssue(
      issues,
      row,
      id,
      'financial_year',
      'invalid-financial-year',
      `"${value}" is not a financial year such as 2016-17.`,
    );
    return null;
  }
  return parsed;
}

function readNullFinancialYear(
  obj: JsonObject,
  row: number,
  id: string | undefined,
  issues: ValidationIssue[],
): boolean {
  const value = obj.financial_year;
  if (value === null || value === undefined) return true;
  addIssue(
    issues,
    row,
    id,
    'financial_year',
    'invalid-value',
    `"financial_year" must be null for a ${String(obj.form)} filing.`,
  );
  return false;
}

function validateRow(
  value: unknown,
  index: number,
): { row: RawFiling | null; issues: ValidationIssue[] } {
  const rowNumber = index + 1;
  const issues: ValidationIssue[] = [];

  if (!isObject(value)) {
    addIssue(issues, rowNumber, undefined, 'row', 'invalid-type', 'Each filing must be an object.');
    return { row: null, issues };
  }

  const rawId = value.id;
  const idForIssues = typeof rawId === 'string' && rawId.trim() ? rawId.trim() : undefined;

  let id: string | null = null;
  if (rawId === undefined || rawId === null) {
    addIssue(issues, rowNumber, undefined, 'id', 'missing-field', '"id" is missing.');
  } else if (typeof rawId !== 'string' || !rawId.trim()) {
    addIssue(issues, rowNumber, undefined, 'id', 'invalid-type', '"id" must be non-empty text.');
  } else {
    id = rawId.trim();
  }

  const rawForm = value.form;
  let form: FilingForm | null = null;
  if (rawForm === undefined || rawForm === null) {
    addIssue(issues, rowNumber, idForIssues, 'form', 'missing-field', '"form" is missing.');
  } else if (typeof rawForm !== 'string') {
    addIssue(issues, rowNumber, idForIssues, 'form', 'invalid-type', '"form" must be text.');
  } else if (!isKnownForm(rawForm)) {
    addIssue(
      issues,
      rowNumber,
      idForIssues,
      'form',
      'unknown-form',
      `"${rawForm}" is not a filing form this story understands.`,
    );
  } else {
    form = rawForm;
  }

  let filedRaw: string | null = null;
  const rawFiled = value.filed;
  if (rawFiled === undefined || rawFiled === null) {
    addIssue(issues, rowNumber, idForIssues, 'filed', 'missing-field', '"filed" is missing.');
  } else if (typeof rawFiled !== 'string') {
    addIssue(issues, rowNumber, idForIssues, 'filed', 'invalid-type', '"filed" must be text.');
  } else if (!parseFilingDate(rawFiled)) {
    addIssue(
      issues,
      rowNumber,
      idForIssues,
      'filed',
      'invalid-date',
      `"${rawFiled}" is not a valid YYYY-MM-DD or DD/MM/YYYY date.`,
    );
  } else {
    filedRaw = rawFiled;
  }

  if (id === null || form === null || filedRaw === null) {
    return { row: null, issues };
  }

  switch (form) {
    case 'Incorporation': {
      readNullFinancialYear(value, rowNumber, id, issues);
      const rawDirectors = value.directors;
      let directors: string[] | null = null;
      if (rawDirectors === undefined || rawDirectors === null) {
        addIssue(issues, rowNumber, id, 'directors', 'missing-field', '"directors" is missing.');
      } else if (
        !Array.isArray(rawDirectors) ||
        rawDirectors.length === 0 ||
        !rawDirectors.every((name) => typeof name === 'string' && name.trim().length > 0)
      ) {
        addIssue(
          issues,
          rowNumber,
          id,
          'directors',
          'invalid-value',
          '"directors" must be a non-empty list of names.',
        );
      } else {
        directors = rawDirectors.map((name: string) => name.trim());
      }
      const capital = readNumber(value, 'capital_inr', rowNumber, id, issues);
      if (capital !== null && capital < 0) {
        addIssue(issues, rowNumber, id, 'capital_inr', 'invalid-value', '"capital_inr" cannot be negative.');
      }
      if (issues.length === 0 && directors && capital !== null) {
        const row: RawIncorporation = {
          id,
          form,
          filed: filedRaw,
          financial_year: null,
          sourceIndex: index,
          directors,
          capital_inr: capital,
        };
        return { row, issues };
      }
      break;
    }

    case 'Accounts': {
      const financialYear = readRequiredFinancialYear(value, rowNumber, id, issues);
      const rawUnit = readString(value, 'unit', rowNumber, id, issues);
      if (rawUnit !== null && !normalizeUnit(rawUnit)) {
        addIssue(
          issues,
          rowNumber,
          id,
          'unit',
          'unknown-unit',
          `Unknown unit "${rawUnit}". Use rupees, lakhs or crores.`,
        );
      }
      const revenue = readNumber(value, 'revenue', rowNumber, id, issues);
      const profit = readNumber(value, 'profit', rowNumber, id, issues);
      let note: string | undefined;
      if (value.note !== undefined && value.note !== null) {
        if (typeof value.note !== 'string') {
          addIssue(issues, rowNumber, id, 'note', 'invalid-type', '"note" must be text.');
        } else {
          note = value.note.trim() || undefined;
        }
      }
      if (issues.length === 0 && financialYear && rawUnit !== null && revenue !== null && profit !== null) {
        const row: RawAccounts = {
          id,
          form,
          filed: filedRaw,
          financial_year: financialYear,
          sourceIndex: index,
          unit: rawUnit,
          revenue,
          profit,
          ...(note !== undefined ? { note } : {}),
        };
        return { row, issues };
      }
      break;
    }

    case 'Annual return': {
      const financialYear = readRequiredFinancialYear(value, rowNumber, id, issues);
      const shareholders = readNumber(value, 'shareholders', rowNumber, id, issues);
      if (shareholders !== null && (!Number.isInteger(shareholders) || shareholders < 0)) {
        addIssue(
          issues,
          rowNumber,
          id,
          'shareholders',
          'invalid-value',
          '"shareholders" must be a whole number of zero or more.',
        );
      }
      if (issues.length === 0 && financialYear && shareholders !== null) {
        const row: RawAnnualReturn = {
          id,
          form,
          filed: filedRaw,
          financial_year: financialYear,
          sourceIndex: index,
          shareholders,
        };
        return { row, issues };
      }
      break;
    }

    case 'Share allotment': {
      readNullFinancialYear(value, rowNumber, id, issues);
      const shares = readNumber(value, 'shares', rowNumber, id, issues);
      if (shares !== null && (!Number.isInteger(shares) || shares <= 0)) {
        addIssue(issues, rowNumber, id, 'shares', 'invalid-value', '"shares" must be a whole number above zero.');
      }
      const raised = readNumber(value, 'raised_inr', rowNumber, id, issues);
      if (raised !== null && raised < 0) {
        addIssue(issues, rowNumber, id, 'raised_inr', 'invalid-value', '"raised_inr" cannot be negative.');
      }
      if (issues.length === 0 && shares !== null && raised !== null) {
        const row: RawShareAllotment = {
          id,
          form,
          filed: filedRaw,
          financial_year: null,
          sourceIndex: index,
          shares,
          raised_inr: raised,
        };
        return { row, issues };
      }
      break;
    }

    case 'Loan registered':
    case 'Loan repaid': {
      readNullFinancialYear(value, rowNumber, id, issues);
      const lender = readString(value, 'lender', rowNumber, id, issues);
      const amount = readNumber(value, 'amount_inr', rowNumber, id, issues);
      if (amount !== null && amount <= 0) {
        addIssue(issues, rowNumber, id, 'amount_inr', 'invalid-value', '"amount_inr" must be above zero.');
      }
      if (issues.length === 0 && lender !== null && amount !== null) {
        const row: RawLoan = {
          id,
          form,
          filed: filedRaw,
          financial_year: null,
          sourceIndex: index,
          lender,
          amount_inr: amount,
        };
        return { row, issues };
      }
      break;
    }

    case 'Director joined':
    case 'Director left': {
      readNullFinancialYear(value, rowNumber, id, issues);
      const name = readString(value, 'name', rowNumber, id, issues);
      if (issues.length === 0 && name !== null) {
        const row: RawDirectorEvent = {
          id,
          form,
          filed: filedRaw,
          financial_year: null,
          sourceIndex: index,
          name,
        };
        return { row, issues };
      }
      break;
    }
  }

  return { row: null, issues };
}

/** Validate the top-level document and each row, keeping valid rows and reporting bad ones. */
export function validateDocument(value: unknown): ValidationResult {
  if (!isObject(value)) {
    return wrongShape(['The top level must be an object with "company" and "filings".']);
  }

  const details: string[] = [];
  if (typeof value.company !== 'string' || !value.company.trim()) {
    details.push('"company" must be a non-empty string.');
  }
  if (!Array.isArray(value.filings)) {
    details.push('"filings" must be an array of filing objects.');
  }
  if (value.note !== undefined && typeof value.note !== 'string') {
    details.push('"note", when present, must be text.');
  }
  if (details.length > 0) return wrongShape(details);

  const company = (value.company as string).trim();
  const rawNote = typeof value.note === 'string' ? value.note.trim() : '';
  const rawFilings = value.filings as unknown[];

  const rows: RawFiling[] = [];
  const issues: ValidationIssue[] = [];

  rawFilings.forEach((rawRow, index) => {
    const result = validateRow(rawRow, index);
    if (result.row) rows.push(result.row);
    issues.push(...result.issues);
  });

  return {
    ok: true,
    note: rawNote || DEFAULT_FICTIONAL_NOTE,
    company,
    rows,
    issues,
    rawRowCount: rawFilings.length,
  };
}
