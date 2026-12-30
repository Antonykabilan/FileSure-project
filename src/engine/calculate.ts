import { formatFyLabel, formatFyShort, formatSignedPercent } from '../lib/format';
import type {
  AnomalyReport,
  CalculatedStory,
  GrowthKpi,
  LossYear,
  MarginPoint,
  ProfitChange,
  ResolvedFilings,
  RevenueChange,
  RevenueMoveOver50,
  UnitAssumption,
  WaterfallStep,
  YearFigure,
} from '../types/filing';

function buildRevenueChange(
  previous: YearFigure,
  current: YearFigure,
  previousMissing: boolean,
): RevenueChange {
  if (previousMissing) {
    return {
      kind: 'not-calculated',
      label: `No growth shown: ${formatFyLabel(previous.financialYear)} is missing`,
      dependsOnAssumption: false,
    };
  }
  const prev = previous.revenueInr;
  const curr = current.revenueInr;
  if (prev === null || curr === null || prev <= 0) {
    return {
      kind: 'not-calculated',
      label: 'Not calculated: prior-year revenue was nil or negative',
      dependsOnAssumption: false,
    };
  }
  const pct = (curr / prev - 1) * 100;
  return {
    kind: 'change',
    pct,
    direction: pct > 0 ? 'rise' : pct < 0 ? 'fall' : 'flat',
    label: formatSignedPercent(pct),
    dependsOnAssumption: previous.unitAdjusted || current.unitAdjusted,
  };
}

/**
 * Profit growth is shown as a percentage only when both years are profitable.
 * Losses move by description and position, never by a growth percentage.
 */
function buildProfitChange(
  previous: YearFigure,
  current: YearFigure,
  previousMissing: boolean,
): ProfitChange {
  if (previousMissing) {
    return {
      kind: 'not-calculated',
      label: `No growth shown: ${formatFyLabel(previous.financialYear)} is missing`,
      dependsOnAssumption: false,
    };
  }
  const prev = previous.profitInr;
  const curr = current.profitInr;
  if (prev === null || curr === null) {
    return {
      kind: 'not-calculated',
      label: 'Not calculated: profit is unavailable',
      dependsOnAssumption: false,
    };
  }

  const dependsOnAssumption = previous.unitAdjusted || current.unitAdjusted;

  if (prev > 0 && curr > 0) {
    const pct = (curr / prev - 1) * 100;
    return {
      kind: 'percentage',
      pct,
      direction: pct > 0 ? 'rise' : pct < 0 ? 'fall' : 'flat',
      label: formatSignedPercent(pct),
      dependsOnAssumption,
    };
  }

  if (prev < 0 && curr > 0) {
    return { kind: 'described', tone: 'improved', label: 'Turned to profit', dependsOnAssumption };
  }
  if (prev > 0 && curr < 0) {
    return { kind: 'described', tone: 'worsened', label: 'Turned to loss', dependsOnAssumption };
  }
  if (prev < 0 && curr < 0) {
    if (curr > prev) {
      return { kind: 'described', tone: 'improved', label: 'Loss narrowed', dependsOnAssumption };
    }
    if (curr < prev) {
      return { kind: 'described', tone: 'worsened', label: 'Loss widened', dependsOnAssumption };
    }
    return { kind: 'described', tone: 'neutral', label: 'Loss unchanged', dependsOnAssumption };
  }
  if (prev === 0 && curr > 0) {
    return { kind: 'described', tone: 'improved', label: 'Turned to profit', dependsOnAssumption };
  }
  if (prev === 0 && curr < 0) {
    return { kind: 'described', tone: 'worsened', label: 'Turned to loss', dependsOnAssumption };
  }
  if (prev > 0 && curr === 0) {
    return { kind: 'described', tone: 'worsened', label: 'Profit fell to zero', dependsOnAssumption };
  }
  if (prev < 0 && curr === 0) {
    return { kind: 'described', tone: 'improved', label: 'Loss narrowed to zero', dependsOnAssumption };
  }
  return { kind: 'described', tone: 'neutral', label: 'No profit in either year', dependsOnAssumption };
}

function buildFigures(resolved: ResolvedFilings, anomalies: AnomalyReport): YearFigure[] {
  const partialYear = anomalies.partialFirstYear?.financialYear ?? null;

  const figures: YearFigure[] = anomalies.years.map((financialYear) => {
    const resolution = resolved.accountsByYear.get(financialYear);
    const active = resolution?.active;
    const assumption: UnitAssumption | undefined = anomalies.unitAssumptions.get(financialYear);
    const factor = assumption?.factor ?? 1;

    const revenueInr = active ? active.revenueInr * factor : null;
    const profitInr = active ? active.profitInr * factor : null;
    const marginPct =
      active && revenueInr !== null && profitInr !== null && revenueInr > 0
        ? (profitInr / revenueInr) * 100
        : null;

    return {
      financialYear,
      shortLabel: formatFyShort(financialYear),
      startYear: Number(financialYear.slice(0, 4)),
      hasAccounts: Boolean(active),
      isHorizon: financialYear === anomalies.horizonYear,
      isPartialFirstYear: financialYear === partialYear,
      filingId: active?.id ?? null,
      supersededFilingIds: resolution?.superseded.map((filing) => filing.id) ?? [],
      revenueInr,
      profitInr,
      revenueFiledInr: active?.revenueInr ?? null,
      profitFiledInr: active?.profitInr ?? null,
      marginPct,
      unitAdjusted: Boolean(assumption),
      revenueChange: null,
      profitChange: null,
    };
  });

  for (let i = 1; i < figures.length; i += 1) {
    const current = figures[i];
    if (!current.hasAccounts) continue;
    const previous = figures[i - 1];
    // The year list is contiguous, so previous is the immediately prior fiscal year.
    const previousMissing = !previous.hasAccounts;
    current.revenueChange = buildRevenueChange(previous, current, previousMissing);
    current.profitChange = buildProfitChange(previous, current, previousMissing);
  }

  return figures;
}

function buildGrowthKpi(figures: YearFigure[], anomalies: AnomalyReport): GrowthKpi {
  const partialYear = anomalies.partialFirstYear?.financialYear ?? null;
  const withAccounts = figures.filter((figure) => figure.hasAccounts);

  if (withAccounts.length < 2) {
    return {
      available: false,
      pct: null,
      baseYear: null,
      endYear: null,
      periods: null,
      spansGap: false,
      dependsOnAssumption: false,
      unavailableReason: 'At least two years of accounts are needed for a yearly growth figure.',
    };
  }

  const base = partialYear
    ? withAccounts.find((figure) => figure.financialYear !== partialYear) ?? null
    : withAccounts[0];
  const latest = withAccounts[withAccounts.length - 1];

  if (!base || latest.startYear <= base.startYear) {
    return {
      available: false,
      pct: null,
      baseYear: base?.financialYear ?? null,
      endYear: latest.financialYear,
      periods: null,
      spansGap: false,
      dependsOnAssumption: false,
      unavailableReason: 'There is no later filed year to compare with the first full year.',
    };
  }

  if (
    base.revenueInr === null ||
    latest.revenueInr === null ||
    base.revenueInr <= 0 ||
    latest.revenueInr <= 0
  ) {
    return {
      available: false,
      pct: null,
      baseYear: base.financialYear,
      endYear: latest.financialYear,
      periods: latest.startYear - base.startYear,
      spansGap: false,
      dependsOnAssumption: false,
      unavailableReason: 'Both the starting and latest years need positive revenue.',
    };
  }

  const periods = latest.startYear - base.startYear;
  const pct = ((latest.revenueInr / base.revenueInr) ** (1 / periods) - 1) * 100;
  const spansGap = figures.some(
    (figure) =>
      figure.startYear > base.startYear &&
      figure.startYear < latest.startYear &&
      !figure.hasAccounts,
  );
  const dependsOnAssumption = figures.some(
    (figure) =>
      figure.hasAccounts &&
      figure.startYear >= base.startYear &&
      figure.startYear <= latest.startYear &&
      figure.unitAdjusted,
  );

  return {
    available: true,
    pct,
    baseYear: base.financialYear,
    endYear: latest.financialYear,
    periods,
    spansGap,
    dependsOnAssumption,
    unavailableReason: null,
  };
}

/**
 * Waterfall of revenue changes, starting at the first full year (FY2017-18
 * for the sample). A gap year produces one labelled multi-year step and never
 * an annual growth rate.
 */
function buildWaterfall(figures: YearFigure[], growth: GrowthKpi): WaterfallStep[] {
  const withAccounts = figures.filter((figure) => figure.hasAccounts);
  if (withAccounts.length === 0) return [];

  const startFigure =
    (growth.baseYear
      ? withAccounts.find((figure) => figure.financialYear === growth.baseYear)
      : undefined) ?? withAccounts[0];
  if (startFigure.revenueInr === null) return [];

  const steps: WaterfallStep[] = [
    {
      key: 'start',
      label: formatFyShort(startFigure.financialYear),
      caption: `${formatFyLabel(startFigure.financialYear)} revenue`,
      kind: 'start',
      baseLakh: 0,
      barLakh: startFigure.revenueInr / 100_000,
      deltaLakh: null,
      endLakh: startFigure.revenueInr / 100_000,
      isLoss: false,
      dependsOnAssumption: startFigure.unitAdjusted,
      isTwoYearStep: false,
    },
  ];

  let previousAccountFigure = startFigure;
  let hasChanges = false;

  for (const figure of withAccounts) {
    if (figure.startYear <= startFigure.startYear) continue;
    if (figure.revenueInr === null) continue;

    const previousRevenue = previousAccountFigure.revenueInr;
    if (previousRevenue === null) {
      previousAccountFigure = figure;
      continue;
    }

    const span = figure.startYear - previousAccountFigure.startYear;
    const delta = (figure.revenueInr - previousRevenue) / 100_000;
    const prevLakh = previousRevenue / 100_000;
    const isMultiYearStep = span > 1;
    const dependsOnAssumption =
      figure.unitAdjusted || previousAccountFigure.unitAdjusted;

    steps.push({
      key: `step-${figure.financialYear}`,
      label: formatFyShort(figure.financialYear),
      caption: isMultiYearStep
        ? `${span === 2 ? 'Two-year' : `${span}-year`} step from ${formatFyShort(previousAccountFigure.financialYear)}`
        : figure.revenueChange?.kind === 'change'
          ? figure.revenueChange.label
          : 'Change',
      kind: isMultiYearStep ? 'two-year' : 'change',
      baseLakh: delta >= 0 ? prevLakh : prevLakh + delta,
      barLakh: Math.abs(delta),
      deltaLakh: delta,
      endLakh: prevLakh + delta,
      isLoss: delta < 0,
      dependsOnAssumption,
      isTwoYearStep: isMultiYearStep,
    });
    hasChanges = true;
    previousAccountFigure = figure;
  }

  if (hasChanges) {
    const latest = withAccounts[withAccounts.length - 1];
    if (latest.revenueInr !== null) {
      steps.push({
        key: 'end',
        label: 'Now',
        caption: `${formatFyLabel(latest.financialYear)} revenue`,
        kind: 'end',
        baseLakh: 0,
        barLakh: latest.revenueInr / 100_000,
        deltaLakh: null,
        endLakh: latest.revenueInr / 100_000,
        isLoss: false,
        dependsOnAssumption: latest.unitAdjusted,
        isTwoYearStep: false,
      });
    }
  }

  return steps;
}

/** Select effective values and derive every number the page shows. */
export function calculateStory(resolved: ResolvedFilings, anomalies: AnomalyReport): CalculatedStory {
  const figures = buildFigures(resolved, anomalies);
  const withAccounts = figures.filter((figure) => figure.hasAccounts);
  const latest = withAccounts.length > 0 ? withAccounts[withAccounts.length - 1] : null;
  const latestAssumption = latest ? anomalies.unitAssumptions.get(latest.financialYear) : undefined;

  const latestRevenue =
    latest && latest.revenueInr !== null
      ? {
          financialYear: latest.financialYear,
          amountInr: latest.revenueInr,
          change: latest.revenueChange,
          unitAdjusted: latest.unitAdjusted,
          unitLabel: latestAssumption?.label ?? null,
        }
      : null;

  const latestProfit =
    latest && latest.profitInr !== null
      ? {
          financialYear: latest.financialYear,
          profitInr: latest.profitInr,
          marginPct: latest.marginPct,
          change: latest.profitChange,
          unitAdjusted: latest.unitAdjusted,
          unitLabel: latestAssumption?.label ?? null,
        }
      : null;

  const revenueGrowth = buildGrowthKpi(figures, anomalies);

  const marginPoints: MarginPoint[] = figures.map((figure) => ({
    financialYear: figure.financialYear,
    shortLabel: figure.shortLabel,
    marginPct: figure.marginPct,
    unitAdjusted: figure.unitAdjusted,
  }));

  const revenueMovesOver50: RevenueMoveOver50[] = [];
  for (let i = 1; i < figures.length; i += 1) {
    const figure = figures[i];
    const change = figure.revenueChange;
    if (change?.kind !== 'change' || Math.abs(change.pct) <= 50) continue;
    revenueMovesOver50.push({
      fromYear: figures[i - 1].financialYear,
      toYear: figure.financialYear,
      pct: change.pct,
      direction: change.pct > 0 ? 'rise' : 'fall',
      dependsOnAssumption: change.dependsOnAssumption,
    });
  }

  const lossYears: LossYear[] = withAccounts
    .filter((figure) => figure.profitInr !== null && figure.profitInr < 0)
    .map((figure) => ({
      financialYear: figure.financialYear,
      profitInr: figure.profitInr as number,
      unitAdjusted: figure.unitAdjusted,
    }));

  return {
    figures,
    latestRevenue,
    latestProfit,
    revenueGrowth,
    marginPoints,
    waterfall: buildWaterfall(figures, revenueGrowth),
    revenueMovesOver50,
    lossYears,
    accountsCount: withAccounts.length,
    financialYearCount: figures.length,
  };
}
