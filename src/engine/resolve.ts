import type {
  AccountsFiling,
  AccountsYearResolution,
  AnnualReturnFiling,
  DuplicateGroup,
  DuplicateRow,
  Filing,
  FiscalYear,
  ResolvedFilings,
} from '../types/filing';

/**
 * Identity used for duplicate detection: every field after normalisation.
 * Original formatting (raw date string, raw number/unit spelling) is excluded.
 */
function normalizedIdentity(filing: Filing): string {
  const base = {
    id: filing.id,
    form: filing.form,
    filed: filing.filed,
    financialYear: filing.financialYear,
  };

  switch (filing.form) {
    case 'Incorporation':
      return JSON.stringify({
        ...base,
        directors: filing.directors,
        capitalInr: filing.capitalInr,
      });
    case 'Accounts':
      return JSON.stringify({
        ...base,
        unit: filing.unit,
        revenueInr: filing.revenueInr,
        profitInr: filing.profitInr,
        note: filing.note ?? null,
      });
    case 'Annual return':
      return JSON.stringify({ ...base, shareholders: filing.shareholders });
    case 'Share allotment':
      return JSON.stringify({
        ...base,
        shares: filing.shares,
        raisedInr: filing.raisedInr,
      });
    case 'Loan registered':
    case 'Loan repaid':
      return JSON.stringify({ ...base, lender: filing.lender, amountInr: filing.amountInr });
    case 'Director joined':
    case 'Director left':
      return JSON.stringify({ ...base, name: filing.name });
  }
}

function duplicateRow(filing: Filing): DuplicateRow {
  return {
    sourceIndex: filing.sourceIndex,
    filedRaw: filing.filedRaw,
    dateFormat: filing.dateFormat,
  };
}

function isLaterAccounts(candidate: AccountsFiling, current: AccountsFiling): boolean {
  if (candidate.filed !== current.filed) return candidate.filed > current.filed;
  return candidate.sourceIndex > current.sourceIndex;
}

function isLaterAnnualReturn(candidate: AnnualReturnFiling, current: AnnualReturnFiling): boolean {
  if (candidate.filed !== current.filed) return candidate.filed > current.filed;
  return candidate.sourceIndex > current.sourceIndex;
}

/**
 * Remove exact duplicates (using Maps for linear grouping), resolve accounts
 * revisions per year, and sort unique filings once.
 */
export function resolveFilings(filings: Filing[]): ResolvedFilings {
  const byId = new Map<string, Filing[]>();
  for (const filing of filings) {
    const group = byId.get(filing.id);
    if (group) group.push(filing);
    else byId.set(filing.id, [filing]);
  }

  const unique: Filing[] = [];
  const duplicateGroups: DuplicateGroup[] = [];

  for (const group of byId.values()) {
    const seen = new Map<string, Filing>();
    for (const filing of group) {
      const key = normalizedIdentity(filing);
      const kept = seen.get(key);
      if (!kept) {
        seen.set(key, filing);
        unique.push(filing);
        continue;
      }
      let duplicateGroup = duplicateGroups.find((item) => item.id === filing.id && item.keptSourceIndex === kept.sourceIndex);
      if (!duplicateGroup) {
        duplicateGroup = {
          id: filing.id,
          keptSourceIndex: kept.sourceIndex,
          removed: [],
          kept: duplicateRow(kept),
        };
        duplicateGroups.push(duplicateGroup);
      }
      duplicateGroup.removed.push(duplicateRow(filing));
    }
  }

  duplicateGroups.sort((a, b) => a.keptSourceIndex - b.keptSourceIndex);
  for (const group of duplicateGroups) {
    group.removed.sort((a, b) => a.sourceIndex - b.sourceIndex);
  }

  // Sort once; every later grouping and display walks this order.
  unique.sort((a, b) => {
    if (a.filed !== b.filed) return a.filed < b.filed ? -1 : 1;
    return a.sourceIndex - b.sourceIndex;
  });

  const accountsGroups = new Map<FiscalYear, AccountsFiling[]>();
  const returnGroups = new Map<FiscalYear, AnnualReturnFiling[]>();

  for (const filing of unique) {
    if (filing.form === 'Accounts') {
      const group = accountsGroups.get(filing.financialYear);
      if (group) group.push(filing);
      else accountsGroups.set(filing.financialYear, [filing]);
    } else if (filing.form === 'Annual return') {
      const group = returnGroups.get(filing.financialYear);
      if (group) group.push(filing);
      else returnGroups.set(filing.financialYear, [filing]);
    }
  }

  const accountsByYear = new Map<FiscalYear, AccountsYearResolution>();
  const supersededSourceIndexes = new Set<number>();

  for (const [financialYear, group] of accountsGroups) {
    let active = group[0];
    for (let i = 1; i < group.length; i += 1) {
      if (isLaterAccounts(group[i], active)) active = group[i];
    }
    const superseded = group
      .filter((filing) => filing !== active)
      .sort((a, b) => {
        if (a.filed !== b.filed) return a.filed < b.filed ? 1 : -1;
        return b.sourceIndex - a.sourceIndex;
      });
    for (const filing of superseded) supersededSourceIndexes.add(filing.sourceIndex);
    accountsByYear.set(financialYear, { financialYear, active, superseded });
  }

  const annualReturnsByYear = new Map<FiscalYear, AnnualReturnFiling>();
  for (const [financialYear, group] of returnGroups) {
    let active = group[0];
    for (let i = 1; i < group.length; i += 1) {
      if (isLaterAnnualReturn(group[i], active)) active = group[i];
    }
    annualReturnsByYear.set(financialYear, active);
  }

  return {
    uniqueFilings: unique,
    duplicateGroups,
    accountsByYear,
    annualReturnsByYear,
    supersededSourceIndexes,
  };
}
