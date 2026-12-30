import { describe, expect, it } from 'vitest';
import sampleJson from '../src/data/filings.json';
import sampleText from '../src/data/filings.json?raw';
import { detectAnomalies } from '../src/engine/anomalies';
import { buildStory } from '../src/engine/buildStory';
import { calculateStory } from '../src/engine/calculate';
import { parseJsonText } from '../src/engine/load';
import {
  normalizeFilings,
  parseFilingDate,
  parseFinancialYear,
} from '../src/engine/normalize';
import { resolveFilings } from '../src/engine/resolve';
import { validateDocument } from '../src/engine/validate';
import type {
  AccountsFiling,
  AnnualReturnFiling,
  Story,
  YearFigure,
} from '../src/types/filing';

function storyFromSample(): Story {
  const result = buildStory(sampleText);
  if (!result.ok) throw new Error(result.error.message);
  return result.story;
}

function runPipeline(document: unknown) {
  const validated = validateDocument(document);
  if (!validated.ok) throw new Error(validated.error.message);
  const normalized = normalizeFilings(validated.rows);
  const resolved = resolveFilings(normalized);
  const anomalies = detectAnomalies(normalized, resolved);
  const calculated = calculateStory(resolved, anomalies);
  return { validated, normalized, resolved, anomalies, calculated };
}

function account(
  id: string,
  financialYear: string,
  filed: string,
  revenue: number,
  profit: number,
  unit = 'lakhs',
): Record<string, unknown> {
  return { id, form: 'Accounts', filed, financial_year: financialYear, unit, revenue, profit };
}

function documentOf(filings: unknown[]): Record<string, unknown> {
  return { note: 'Made up for a test.', company: 'Test Components Private Limited', filings };
}

function lakhs(value: number | null): number | null {
  return value === null ? null : Number((value / 100_000).toFixed(1));
}

function figure(story: Story, financialYear: string): YearFigure {
  const found = story.figures.find((item) => item.financialYear === financialYear);
  if (!found) throw new Error(`Missing figure ${financialYear}`);
  return found;
}

describe('sample story numbers', () => {
  it('has 19 rows and 18 unique filings', () => {
    expect(sampleJson.filings).toHaveLength(19);
    const story = storyFromSample();
    expect(story.meta.rawRowCount).toBe(19);
    expect(story.meta.uniqueFilingCount).toBe(18);
    expect(story.filings).toHaveLength(18);
  });

  it('reproduces the expected revenue and profit series in lakh', () => {
    const story = storyFromSample();
    expect(story.figures.map((item) => item.shortLabel)).toEqual([
      'FY17',
      'FY18',
      'FY19',
      'FY20',
      'FY21',
      'FY22',
      'FY23',
      'FY24',
      'FY25',
      'FY26',
    ]);
    expect(story.figures.map((item) => lakhs(item.revenueInr))).toEqual([
      18.4, 96.4, 214.7, 198.3, null, 412.9, 638, 891, 1124.6, null,
    ]);
    expect(story.figures.map((item) => lakhs(item.profitInr))).toEqual([
      -3.1, 4.1, 18.2, -22.6, null, 29.8, 54, 77, 102.3, null,
    ]);
  });

  it('uses the revised FY2021-22 accounts and keeps the original as superseded', () => {
    const story = storyFromSample();
    const fy22 = figure(story, '2021-22');
    expect(fy22.filingId).toBe('S1171');
    expect(fy22.supersededFilingIds).toEqual(['S1166']);
    expect(lakhs(fy22.revenueInr)).toBe(412.9);
    expect(lakhs(fy22.profitInr)).toBe(29.8);

    const oldRow = story.filings.find((row) => row.filingId === 'S1166');
    expect(oldRow?.status).toBe('Superseded');
    expect(oldRow?.supersededBy).toBe('S1171');
    expect(story.timeline.find((year) => year.financialYear === '2021-22')?.account?.supersededIds).toEqual([
      'S1166',
    ]);
  });

  it('reads FY2023-24 with the assumed crore unit and marks every dependent growth figure', () => {
    const story = storyFromSample();
    const fy24 = figure(story, '2023-24');
    expect(fy24.unitAdjusted).toBe(true);
    expect(fy24.revenueFiledInr).toBe(891_000);
    expect(fy24.profitFiledInr).toBe(77_000);
    expect(fy24.revenueInr).toBe(89_100_000);
    expect(fy24.profitInr).toBe(7_700_000);
    expect(fy24.revenueChange?.dependsOnAssumption).toBe(true);
    expect(fy24.profitChange?.dependsOnAssumption).toBe(true);

    const fy25 = figure(story, '2024-25');
    expect(fy25.revenueChange?.dependsOnAssumption).toBe(true);
    expect(fy25.profitChange?.dependsOnAssumption).toBe(true);

    expect(story.kpis.revenueGrowth.dependsOnAssumption).toBe(true);
    const unitCheck = story.checks.find((check) => check.id === 'unit-assumption-2023-24');
    expect(unitCheck?.what).toContain('₹8.91 lakh');
    expect(unitCheck?.what).toContain('₹0.77 lakh');
    expect(unitCheck?.handled).toContain('Unit assumed: crores');
    expect(story.filings.find((row) => row.filingId === 'S1239')?.rawFields).toEqual(
      expect.arrayContaining([
        { label: 'Unit (raw)', value: 'lakhs' },
        { label: 'Revenue (raw)', value: '8.91' },
        { label: 'Profit (raw)', value: '0.77' },
      ]),
    );
  });

  it('calculates latest margin and the since-FY18 yearly growth figure', () => {
    const story = storyFromSample();
    const profit = story.kpis.latestProfit;
    const growth = story.kpis.revenueGrowth;
    expect(profit?.financialYear).toBe('2024-25');
    expect(profit?.marginPct).toBeCloseTo(9.0966, 3);
    expect(lakhs(story.kpis.latestRevenue?.amountInr ?? null)).toBe(1124.6);

    expect(growth.available).toBe(true);
    expect(growth.baseYear).toBe('2017-18');
    expect(growth.endYear).toBe('2024-25');
    expect(growth.periods).toBe(7);
    expect(growth.pct).toBeCloseTo(42.0422, 3);
    expect(growth.spansGap).toBe(true);
    expect(growth.dependsOnAssumption).toBe(true);
  });
});

describe('sample anomalies and checks', () => {
  it('detects duplicate, date format, revision, unit, gap, returns and loan issues', () => {
    const validated = validateDocument(sampleJson);
    if (!validated.ok) throw new Error('sample should validate');
    const normalized = normalizeFilings(validated.rows);
    const resolved = resolveFilings(normalized);
    const anomalies = detectAnomalies(normalized, resolved);

    expect(resolved.duplicateGroups).toHaveLength(1);
    expect(resolved.duplicateGroups[0].id).toBe('S1081');
    expect(resolved.duplicateGroups[0].removed).toHaveLength(1);
    expect(anomalies.dateFormatDifferences).toHaveLength(1);
    expect(anomalies.dateFormatDifferences[0].filedRaw).toBe('29/10/2019');

    expect(anomalies.revisions).toEqual([
      expect.objectContaining({ activeId: 'S1171', supersededId: 'S1166', financialYear: '2021-22' }),
    ]);
    expect(anomalies.missingAccountYears).toEqual(['2020-21']);
    expect(anomalies.missingAnnualReturns).toEqual([
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
      '2023-24',
      '2024-25',
    ]);
    expect(anomalies.horizonYear).toBe('2025-26');
    expect(anomalies.partialFirstYear).toEqual(
      expect.objectContaining({ financialYear: '2016-17', incorporationId: 'S1001' }),
    );
    expect(anomalies.loanOrderIssues).toEqual([
      expect.objectContaining({
        repaymentId: 'S1190',
        repaymentFiled: '2019-06-30',
        registrationId: 'S1102',
        registrationFiled: '2020-01-20',
      }),
    ]);
    expect(anomalies.unitAssumptions.size).toBe(1);
    expect(anomalies.unitAssumptions.get('2023-24')?.label).toBe('Unit assumed: crores');
  });

  it('includes checks for every required topic, each with what, why and how', () => {
    const story = storyFromSample();
    const ids = story.checks.map((check) => check.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'unit-assumption-2023-24',
        'missing-accounts',
        'missing-annual-returns',
        'loan-order-S1190',
        'empty-horizon-year',
        'revision-2021-22-S1166',
        'loss-years',
        'revenue-moves-over-50',
        'duplicate-filings',
        'date-format-differences',
        'partial-first-year',
      ]),
    );
    for (const check of story.checks) {
      expect(check.title.length).toBeGreaterThan(3);
      expect(check.what.length).toBeGreaterThan(10);
      expect(check.why.length).toBeGreaterThan(10);
      expect(check.handled.length).toBeGreaterThan(10);
      expect(['check', 'note', 'info']).toContain(check.severity);
    }
    expect(story.checks.some((check) => check.severity === 'check')).toBe(true);
    expect(story.checks.find((check) => check.id === 'empty-horizon-year')?.severity).toBe('note');
  });

  it('never declares a loan closed or outstanding', () => {
    const story = storyFromSample();
    const loanText = (
      JSON.stringify(story.people.loan) +
      JSON.stringify(story.checks.filter((check) => check.id.startsWith('loan-order')))
    ).toLowerCase();
    expect(loanText).not.toContain('outstanding');
    expect(loanText).not.toContain('loan is closed');
    expect(loanText).not.toContain('loan closed');
  });

  it('reports the three revenue moves over 50 percent', () => {
    const pipeline = runPipeline(sampleJson);
    expect(
      pipeline.calculated.revenueMovesOver50.map((move) => [move.toYear, Number(move.pct.toFixed(1))]),
    ).toEqual([
      ['2017-18', 423.9],
      ['2018-19', 122.7],
      ['2022-23', 54.5],
    ]);
  });
});

describe('growth and loss language', () => {
  it('uses no profit growth percentage when either year is zero or negative', () => {
    const story = storyFromSample();
    expect(figure(story, '2017-18').profitChange).toEqual(
      expect.objectContaining({ kind: 'described', label: 'Turned to profit' }),
    );
    expect(figure(story, '2019-20').profitChange).toEqual(
      expect.objectContaining({ kind: 'described', label: 'Turned to loss' }),
    );
    for (const year of ['2017-18', '2019-20']) {
      expect(figure(story, year).profitChange?.label).not.toContain('%');
      expect(figure(story, year).profitChange?.dependsOnAssumption).toBe(false);
    }
    expect(figure(story, '2018-19').profitChange?.label).toBe('+343.9%');
    expect(figure(story, '2022-23').profitChange?.label).toBe('+81.2%');
  });

  it('does not calculate growth across the missing year', () => {
    const story = storyFromSample();
    expect(figure(story, '2020-21').revenueChange).toBeNull();
    expect(figure(story, '2021-22').revenueChange).toEqual(
      expect.objectContaining({ kind: 'not-calculated' }),
    );
    expect(figure(story, '2021-22').profitChange).toEqual(
      expect.objectContaining({ kind: 'not-calculated' }),
    );
    expect(figure(story, '2021-22').revenueChange?.label).toContain('FY2020-21 is missing');
  });

  it('describes loss narrowing and widening without percentages', () => {
    const doc = documentOf([
      account('A1', '2018-19', '2019-10-01', 100, -20),
      account('A2', '2019-20', '2020-10-01', 110, -10),
      account('A3', '2020-21', '2021-10-01', 120, -15),
      account('A4', '2021-22', '2022-10-01', 130, 0),
      account('A5', '2022-23', '2023-10-01', 140, 5),
    ]);
    const pipeline = runPipeline(doc);
    const labels = pipeline.calculated.figures.map((item) => item.profitChange?.label ?? null);
    // The final filed date falls in the next financial year, so it adds an empty horizon slot.
    expect(labels).toEqual([
      null,
      'Loss narrowed',
      'Loss widened',
      'Loss narrowed to zero',
      'Turned to profit',
      null,
    ]);
    expect(pipeline.calculated.figures[5].isHorizon).toBe(true);
    for (const label of labels.slice(1, 5)) expect(label).not.toContain('%');
  });
});

describe('timeline, people and filings', () => {
  it('keeps FY2021 as an empty labelled gap and FY2025-26 as an empty horizon year', () => {
    const story = storyFromSample();
    const fy21 = story.timeline.find((year) => year.financialYear === '2020-21');
    expect(fy21?.hasAccounts).toBe(false);
    expect(fy21?.account).toBeNull();
    expect(fy21?.note).toContain('No accounts');
    expect(fy21?.annualReturn).toBeNull();

    const horizon = story.timeline[story.timeline.length - 1];
    expect(horizon.financialYear).toBe('2025-26');
    expect(horizon.isHorizon).toBe(true);
    expect(horizon.hasAccounts).toBe(false);
    expect(horizon.annualReturn).toBeNull();
    expect(horizon.events).toHaveLength(0);
  });

  it('places filing events and the assumed-unit note in the right years', () => {
    const story = storyFromSample();
    const fy17 = story.timeline.find((year) => year.financialYear === '2016-17');
    const fy19 = story.timeline.find((year) => year.financialYear === '2018-19');
    const fy20 = story.timeline.find((year) => year.financialYear === '2019-20');
    const fy21 = story.timeline.find((year) => year.financialYear === '2020-21');
    const fy24 = story.timeline.find((year) => year.financialYear === '2023-24');
    const fy26 = story.timeline.find((year) => year.financialYear === '2025-26');

    expect(fy17?.isPartialFirstYear).toBe(true);
    expect(fy17?.events.map((event) => event.filingId)).toEqual(['S1001']);
    expect(fy19?.events.map((event) => event.filingId)).toEqual(['S1077']);
    expect(fy20?.events.find((event) => event.filingId === 'S1190')?.flagged).toBe(true);
    expect(fy20?.events.find((event) => event.filingId === 'S1102')?.flagged).toBe(false);
    expect(fy21?.events.map((event) => event.filingId)).toEqual(['S1130', 'S1131']);
    expect(fy24?.account?.unitAdjusted).toBe(true);
    expect(fy24?.note).toContain('Unit assumed: crores');
    expect(fy26?.note).toBe('Nothing is filed for this year in this file.');
  });

  it('resolves the board, ownership, allotment and loan facts without inventing status', () => {
    const story = storyFromSample();
    const people = story.people;
    expect(people.directors.current).toEqual(['Meera Joshi', 'Farah Khan']);
    expect(people.directors.former.map((person) => person.name)).toEqual(['Arvind Rao']);
    expect(story.kpis.directors.count).toBe(2);

    expect(people.capital?.amountInr).toBe(100_000);
    expect(people.allotments).toHaveLength(1);
    expect(people.allotments[0].shares).toBe(15_000);
    expect(people.allotments[0].raisedInr).toBe(4_500_000);
    expect(people.allotments[0].impliedPriceInr).toBe(300);

    expect(people.ownership.returns.map((item) => [item.financialYear, item.shareholders])).toEqual([
      ['2016-17', 2],
      ['2017-18', 2],
      ['2022-23', 5],
    ]);
    expect(people.ownership.note).toContain('does not name the shareholders');

    expect(people.loan.registrations).toHaveLength(1);
    expect(people.loan.repayments).toHaveLength(1);
    expect(people.loan.repayments[0].hasEarlierMatchingRegistration).toBe(false);
    expect(people.loan.registrations[0].hasLaterRepayment).toBe(false);
    expect(people.loan.note).toContain('no loan status is inferred');
  });

  it('lists all unique filings newest first, with raw values on hand', () => {
    const story = storyFromSample();
    expect(story.filings[0].filingId).toBe('S1266');
    expect(story.filings[story.filings.length - 1].filingId).toBe('S1001');
    expect(story.filings.filter((row) => row.filingId === 'S1081')).toHaveLength(1);
    expect(story.filings.find((row) => row.filingId === 'S1239')?.summary).toContain('₹891 lakh');
    expect(story.filings.find((row) => row.filingId === 'S1239')?.unitAdjusted).toBe(true);
    expect(story.filings.find((row) => row.filingId === 'S1166')?.status).toBe('Superseded');
  });
});

describe('parsing, validation and robustness', () => {
  it('accepts both date formats and rejects impossible dates', () => {
    expect(parseFilingDate('2019-10-29')).toEqual({ iso: '2019-10-29', format: 'YYYY-MM-DD' });
    expect(parseFilingDate('29/10/2019')).toEqual({ iso: '2019-10-29', format: 'DD/MM/YYYY' });
    expect(parseFilingDate('31/02/2020')).toBeNull();
    expect(parseFilingDate('10/29/2019')).toBeNull();
    expect(parseFilingDate('29-10-2019')).toBeNull();
    expect(parseFinancialYear('2016-17')).toBe('2016-17');
    expect(parseFinancialYear('2016-18')).toBeNull();
  });

  it('returns clear errors for empty, invalid, oversized and wrongly shaped input', () => {
    const empty = buildStory('   ');
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error.code).toBe('empty-input');

    const invalid = buildStory('{ nope');
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.error.code).toBe('invalid-json');

    const huge = buildStory(`{"company":"X","filings":[]}${' '.repeat(2 * 1024 * 1024)}`);
    expect(huge.ok).toBe(false);
    if (!huge.ok) expect(huge.error.code).toBe('too-large');

    const wrongShape = buildStory(JSON.stringify({ company: 'X', filings: 'nope' }));
    expect(wrongShape.ok).toBe(false);
    if (!wrongShape.ok) {
      expect(wrongShape.error.code).toBe('wrong-shape');
      expect(wrongShape.error.details.join(' ')).toContain('filings');
    }

    expect(parseJsonText('').ok).toBe(false);
  });

  it('rejects empty filings and files with no usable accounts', () => {
    const none = buildStory(JSON.stringify(documentOf([])));
    expect(none.ok).toBe(false);
    if (!none.ok) expect(none.error.code).toBe('no-usable-filings');

    const badRows = buildStory(
      JSON.stringify(documentOf([{ id: 'X1', form: 'Accounts', filed: 'nope' }])),
    );
    expect(badRows.ok).toBe(false);
    if (!badRows.ok) {
      expect(badRows.error.code).toBe('no-usable-filings');
      expect(badRows.error.details.join(' ')).toContain('Row 1');
    }

    const noAccounts = buildStory(
      JSON.stringify(
        documentOf([
          {
            id: 'X1',
            form: 'Annual return',
            filed: '2020-10-01',
            financial_year: '2019-20',
            shareholders: 3,
          },
        ]),
      ),
    );
    expect(noAccounts.ok).toBe(false);
    if (!noAccounts.ok) expect(noAccounts.error.code).toBe('no-accounts');
  });

  it('keeps valid rows, skips unknown units and bad rows, and shows a notice', () => {
    const doc = documentOf([
      account('G1', '2018-19', '2019-10-01', 100, 5, 'lakhs'),
      account('G2', '2019-20', '2020-10-01', 120, 6, 'bushels'),
      { id: 'G3', form: 'Mystery', filed: '2020-10-01' },
      account('G4', '2020-21', '2021-10-01', 140, 7, 'lakhs'),
    ]);
    const story = (() => {
      const result = buildStory(JSON.stringify(doc));
      if (!result.ok) throw new Error(result.error.message);
      return result.story;
    })();

    expect(story.meta.rawRowCount).toBe(4);
    expect(story.meta.uniqueFilingCount).toBe(2);
    expect(story.meta.skippedRowCount).toBe(2);
    expect(story.filings.map((row) => row.filingId)).toEqual(['G4', 'G1']);
    expect(story.notices[0].message).toContain('2 rows were skipped');
    const info = story.checks.find((check) => check.id === 'unreadable-rows');
    expect(info?.severity).toBe('info');
    expect(info?.what).toContain('Unknown unit "bushels"');
    expect(story.company).toBe('Test Components Private Limited');
  });

  it('treats rows as duplicates only when every normalised field matches', () => {
    const rows = [
      account('D1', '2018-19', '29/10/2019', 214.7, 18.2),
      account('D1', '2018-19', '2019-10-29', 214.7, 18.2),
      account('D2', '2019-20', '2020-10-01', 200, 10),
      // Same id, different revenue: not a duplicate.
      account('D2', '2019-20', '2020-10-01', 201, 10),
      // Same data, different id: not a duplicate.
      account('D3', '2019-20', '2020-10-01', 200, 10),
    ];
    const validated = validateDocument(documentOf(rows));
    if (!validated.ok) throw new Error('should validate');
    const resolved = resolveFilings(normalizeFilings(validated.rows));
    expect(resolved.duplicateGroups).toHaveLength(1);
    expect(resolved.duplicateGroups[0].id).toBe('D1');
    expect(resolved.uniqueFilings).toHaveLength(4);
  });

  it('does not classify a 19x outlier as a suspect unit', () => {
    const doc = documentOf([
      account('U1', '2017-18', '2018-10-01', 100, 5),
      account('U2', '2018-19', '2019-10-01', 1900, 80),
      account('U3', '2019-20', '2020-10-01', 100, 5),
    ]);
    const pipeline = runPipeline(doc);
    expect(pipeline.anomalies.unitAssumptions.size).toBe(0);
    expect(lakhs(pipeline.calculated.figures[1].revenueInr)).toBe(1900);
  });

  it('classifies a 20x outlier as a suspect unit when times 100 is within 3x', () => {
    const doc = documentOf([
      account('U1', '2017-18', '2018-10-01', 170, 5),
      account('U2', '2018-19', '2019-10-01', 5, 0.25),
      account('U3', '2019-20', '2020-10-01', 180, 5),
    ]);
    const pipeline = runPipeline(doc);
    expect(pipeline.anomalies.unitAssumptions.has('2018-19')).toBe(true);
    const adjusted = pipeline.calculated.figures[1];
    expect(adjusted.unitAdjusted).toBe(true);
    expect(lakhs(adjusted.revenueInr)).toBe(500);
    expect(lakhs(adjusted.profitInr)).toBe(25);
  });

  it('handles a long company name and hundreds of filings without failing', () => {
    const rows: unknown[] = [];
    for (let i = 0; i < 120; i += 1) {
      const start = 2000 + i;
      rows.push(
        account(
          `LONG-${i}`,
          `${start}-${String((start + 1) % 100).padStart(2, '0')}`,
          `${start + 1}-10-01`,
          100 + i,
          5 + i / 10,
        ),
      );
    }
    const company = 'A '.repeat(180) + 'Packaging Private Limited';
    const result = buildStory(JSON.stringify({ company, filings: rows }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.story.meta.uniqueFilingCount).toBe(120);
      // The last accounts are filed in the following financial year, which adds an empty horizon slot.
      expect(result.story.figures).toHaveLength(121);
      expect(result.story.company.length).toBeGreaterThan(300);
    }
  });

  it('handles generic uploaded data without relying on sample ids or names', () => {
    const doc = {
      company: 'Kestrel Boxes LLP',
      note: 'Test data.',
      filings: [
        account('Z9', '2022-23', '2023-10-01', 50, 2),
        account('Z8', '2023-24', '2024-10-01', 60, -3),
      ],
    };
    const result = buildStory(JSON.stringify(doc));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.story.headline[0]).toContain('Kestrel Boxes LLP');
      expect(figure(result.story, '2023-24').profitChange?.label).toBe('Turned to loss');
      expect(result.story.filings.map((row) => row.filingId)).toEqual(['Z8', 'Z9']);
    }
  });
});

describe('final selected values', () => {
  it('keeps internal whole-rupee storage and converts crores/lakhs correctly', () => {
    const pipeline = runPipeline(sampleJson);
    const accounts = pipeline.normalized.filter(
      (filing): filing is AccountsFiling => filing.form === 'Accounts',
    );
    const fy23 = accounts.find((filing) => filing.financialYear === '2022-23');
    expect(fy23?.revenueInr).toBe(63_800_000);
    expect(fy23?.profitInr).toBe(5_400_000);
    const annualReturns = pipeline.normalized.filter(
      (filing): filing is AnnualReturnFiling => filing.form === 'Annual return',
    );
    expect(annualReturns).toHaveLength(3);
  });
});
