import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  BarShapeProps,
  TooltipContentProps,
  XAxisTickContentProps,
} from 'recharts';
import { PLUM } from '../constants';
import { formatFyLabel, formatLakhsFromInr, formatNumber, formatPercent } from '../lib/format';
import { buildScale } from '../lib/scale';
import { useInView } from '../hooks/useInView';
import type { Story, YearFigure } from '../types/filing';
import { MarginChart } from './MarginChart';
import { SectionHeader } from './SectionHeader';
import { WaterfallChart } from './WaterfallChart';

interface FinancialChartProps {
  story: Story;
}

type TickNoteTone = 'flag' | 'quiet';

interface ChartDatum extends YearFigure {
  revenueLakh: number | null;
  profitLakh: number | null;
  tickNote: string | null;
  tickTone: TickNoteTone;
}

const REVENUE_GRADIENT_ID = 'fs-revenue-gradient';
const REVENUE_HATCH_ID = 'fs-revenue-hatch';
const ASSUMED_HATCH_ID = 'fs-profit-assumed-hatch';
const LOSS_HATCH_ID = 'fs-profit-loss-hatch';
const LEGEND_HATCH_ID = 'fs-legend-hatch';

const AXIS_TICK_STYLE = { fill: PLUM.muted, fontSize: 11.5, fontWeight: 500 };
const CHART_MARGIN = { top: 24, right: 4, left: 0, bottom: 0 };
const Y_AXIS_WIDTH = 46;

function toChartDatum(figure: YearFigure): ChartDatum {
  let tickNote: string | null = null;
  let tickTone: TickNoteTone = 'quiet';
  if (!figure.hasAccounts) {
    tickNote = figure.isHorizon ? 'not yet' : 'missing';
  } else if (figure.unitAdjusted) {
    tickNote = 'assumed *';
    tickTone = 'flag';
  } else if (figure.isPartialFirstYear) {
    tickNote = 'partial';
    tickTone = 'flag';
  }

  return {
    ...figure,
    revenueLakh: figure.revenueInr === null ? null : figure.revenueInr / 100_000,
    profitLakh: figure.profitInr === null ? null : figure.profitInr / 100_000,
    tickNote,
    tickTone,
  };
}

function axisValueLabel(value: number): string {
  return formatNumber(value, 0);
}

function YearTick({
  x,
  y,
  payload,
  data,
}: XAxisTickContentProps & { data: ChartDatum[] }) {
  const label = String(payload?.value ?? '');
  const datum = data.find((item) => item.shortLabel === label);
  if (!datum) return null;
  const isMissing = !datum.hasAccounts;

  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={0}
        y={13}
        textAnchor="middle"
        className={`chart-tick-label${isMissing ? ' chart-tick-label--empty' : ''}`}
      >
        {label}
      </text>
      {datum.tickNote ? (
        <text
          x={0}
          y={27}
          textAnchor="middle"
          className={`chart-tick-note chart-tick-note--${datum.tickTone}`}
        >
          {datum.tickNote}
        </text>
      ) : null}
    </g>
  );
}

function RevenueBarShape(props: BarShapeProps) {
  const datum = props.payload as ChartDatum | undefined;
  if (!datum || datum.revenueLakh === null) return null;
  const { x, y, width, height } = props;
  if (width <= 0 || height <= 0) return null;

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill={`url(#${REVENUE_GRADIENT_ID})`}
      />
      {datum.unitAdjusted ? (
        <rect x={x} y={y} width={width} height={height} fill={`url(#${REVENUE_HATCH_ID})`} />
      ) : null}
    </g>
  );
}

function ProfitBarShape(props: BarShapeProps) {
  const datum = props.payload as ChartDatum | undefined;
  if (!datum || datum.profitLakh === null) return null;
  const { x, y, width, height } = props;
  if (width <= 0 || height <= 0) return null;

  const isLoss = datum.profitLakh < 0;
  const fill = isLoss
    ? `url(#${LOSS_HATCH_ID})`
    : datum.unitAdjusted
      ? `url(#${ASSUMED_HATCH_ID})`
      : PLUM.plum700;
  const centerX = x + width / 2;
  const labelInside = height >= 22;
  const labelY = labelInside ? y + height - 6 : y + height + 12;

  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={fill} />
      {isLoss ? (
        <text x={centerX} y={labelY} textAnchor="middle" className="chart-loss-label">
          Loss
        </text>
      ) : null}
    </g>
  );
}

interface ChartTooltipProps extends TooltipContentProps {
  mode: 'revenue' | 'profit';
}

function ChartTooltip({ active, payload, mode }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload as ChartDatum | undefined;
  if (!datum) return null;

  const revenueChange = datum.revenueChange;
  const profitChange = datum.profitChange;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-head">
        <span className="chart-tooltip-year">{formatFyLabel(datum.financialYear)}</span>
        {datum.isPartialFirstYear ? <span className="tt-tag">Partial first year</span> : null}
        {datum.unitAdjusted ? <span className="tt-tag">Assumed unit</span> : null}
      </div>

      {!datum.hasAccounts ? (
        <p className="chart-tooltip-empty">
          {datum.isHorizon
            ? 'Nothing is filed for this year in this file.'
            : 'No accounts are filed for this year. The slot is left empty.'}
        </p>
      ) : mode === 'revenue' && datum.revenueInr !== null ? (
        <>
          <p className="chart-tooltip-value num">{formatLakhsFromInr(datum.revenueInr)}</p>
          <p className="chart-tooltip-sub">
            Revenue{' '}
            {revenueChange
              ? revenueChange.kind === 'change'
                ? `· ${revenueChange.label} year on year${revenueChange.dependsOnAssumption ? ' *' : ''}`
                : `· ${revenueChange.label}`
              : '· first year on file'}
          </p>
        </>
      ) : mode === 'profit' && datum.profitInr !== null ? (
        <>
          <p className="chart-tooltip-value num">
            {formatLakhsFromInr(datum.profitInr)}
            {datum.profitInr < 0 ? <span className="tt-loss-tag">Loss</span> : null}
          </p>
          <p className="chart-tooltip-sub">
            Profit
            {datum.marginPct !== null ? ` · ${formatPercent(datum.marginPct)} margin` : ''}
            {profitChange
              ? profitChange.kind === 'not-calculated'
                ? ` · ${profitChange.label}`
                : ` · ${profitChange.label}${profitChange.dependsOnAssumption ? ' *' : ''}`
              : ''}
          </p>
        </>
      ) : null}

      {datum.unitAdjusted && datum.revenueFiledInr !== null && datum.profitFiledInr !== null ? (
        <p className="chart-tooltip-note">
          Unit assumed: crores. Filed as {formatLakhsFromInr(datum.revenueFiledInr, 2)} revenue and{' '}
          {formatLakhsFromInr(datum.profitFiledInr, 2)} profit; both ×100 here.
        </p>
      ) : null}

      {datum.supersededFilingIds.length > 0 ? (
        <p className="chart-tooltip-note">
          Revised: uses {datum.filingId}. Earlier filing{' '}
          {datum.supersededFilingIds.join(', ')} is superseded.
        </p>
      ) : null}
    </div>
  );
}

interface ChartLegendProps {
  hasAssumedYear: boolean;
  missingYears: string[];
  horizonYear: string | null;
}

function Swatch({
  kind,
}: {
  kind: 'revenue' | 'profit' | 'hatch' | 'loss' | 'empty';
}) {
  return (
    <svg className="legend-swatch" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      {kind === 'revenue' ? <rect x="2" y="2" width="16" height="16" rx="1" fill={PLUM.plum900} /> : null}
      {kind === 'profit' ? <rect x="2" y="2" width="16" height="16" rx="1" fill={PLUM.plum700} /> : null}
      {kind === 'hatch' ? (
        <>
          <defs>
            <pattern
              id={LEGEND_HATCH_ID}
              patternUnits="userSpaceOnUse"
              width="5"
              height="5"
              patternTransform="rotate(45)"
            >
              <rect width="1.8" height="5" fill={PLUM.plum500} fillOpacity="0.85" />
            </pattern>
          </defs>
          <rect x="2" y="2" width="16" height="16" rx="1" fill={PLUM.plum100} />
          <rect x="2" y="2" width="16" height="16" rx="1" fill={`url(#${LEGEND_HATCH_ID})`} />
        </>
      ) : null}
      {kind === 'loss' ? (
        <>
          <rect x="2" y="6" width="16" height="12" rx="1" fill={PLUM.plum100} />
          <path
            d="M3 18 L18 6 M8 18 L18 10 M13 18 L18 14"
            stroke={PLUM.plum500}
            strokeWidth="1.8"
            fill="none"
          />
          <rect x="2" y="6" width="16" height="12" rx="1" fill="none" stroke={PLUM.plum700} strokeWidth="1" />
        </>
      ) : null}
      {kind === 'empty' ? (
        <>
          <rect
            x="2.5"
            y="2.5"
            width="15"
            height="15"
            rx="1"
            fill={PLUM.plum100}
            fillOpacity="0.65"
            stroke={PLUM.plum500}
            strokeDasharray="3 2"
          />
        </>
      ) : null}
    </svg>
  );
}

function ChartLegend({ hasAssumedYear, missingYears, horizonYear }: ChartLegendProps) {
  return (
    <ul className="chart-legend" aria-label="Chart key">
      <li>
        <Swatch kind="revenue" />
        <span>Revenue: plum gradient columns</span>
      </li>
      <li>
        <Swatch kind="profit" />
        <span>Profit: solid plum columns</span>
      </li>
      <li>
        <Swatch kind="hatch" />
        <span>Hatched: {hasAssumedYear ? 'unit assumed: crores, or ' : ''}a loss below zero</span>
      </li>
      <li>
        <Swatch kind="empty" />
        <span>
          Empty pale slot:{' '}
          {[missingYears.length > 0 ? `${missingYears.join(', ')} no accounts` : null, horizonYear ? `${horizonYear} nothing filed yet` : null]
            .filter(Boolean)
            .join('; ') || 'no accounts filed'}
        </span>
      </li>
    </ul>
  );
}

function changeText(label: string | null, dependsOnAssumption = false): string {
  if (!label) return '—';
  return `${label}${dependsOnAssumption ? ' *' : ''}`;
}

function ValueTable({ figures }: { figures: YearFigure[] }) {
  return (
    <div className="value-table-wrap">
      <div className="value-table-head">
        <h4>Values behind the charts</h4>
        <p>Same years, same order as the columns. Figures in ₹ lakh, with margin and notes.</p>
      </div>
      <table className="value-table">
        <caption className="sr-only">
          Revenue, profit, changes and notes by financial year in lakh of rupees
        </caption>
        <thead>
          <tr>
            <th scope="col">Year</th>
            <th scope="col">Revenue</th>
            <th scope="col">Revenue change</th>
            <th scope="col">Profit &amp; margin</th>
            <th scope="col">Profit change</th>
            <th scope="col">Notes</th>
          </tr>
        </thead>
        <tbody>
          {figures.map((figure) => {
            const notes: string[] = [];
            if (!figure.hasAccounts) {
              notes.push(
                figure.isHorizon
                  ? 'Nothing filed for this year yet.'
                  : 'No accounts in this file; slot left empty.',
              );
            }
            if (figure.isPartialFirstYear) notes.push('Partial first year.');
            if (figure.unitAdjusted && figure.revenueFiledInr !== null && figure.profitFiledInr !== null) {
              notes.push(
                `Unit assumed: crores (×100); filed as ${formatLakhsFromInr(figure.revenueFiledInr, 2)} revenue, ${formatLakhsFromInr(figure.profitFiledInr, 2)} profit.`,
              );
            }
            if (figure.supersededFilingIds.length > 0) {
              notes.push(`Uses ${figure.filingId}; ${figure.supersededFilingIds.join(', ')} superseded.`);
            }

            return (
              <tr key={figure.financialYear}>
                <th scope="row" data-label="Year">
                  <span className="num">{figure.shortLabel}</span>
                  {figure.isPartialFirstYear ? <span className="table-tag">partial</span> : null}
                </th>
                <td data-label="Revenue" className="num">
                  {figure.revenueInr !== null ? formatLakhsFromInr(figure.revenueInr) : '—'}
                </td>
                <td data-label="Revenue change">
                  {figure.hasAccounts && figure.revenueChange
                    ? changeText(figure.revenueChange.label, figure.revenueChange.dependsOnAssumption)
                    : '—'}
                </td>
                <td data-label="Profit & margin">
                  {figure.profitInr !== null ? (
                    <>
                      <span className={`num${figure.profitInr < 0 ? ' value-loss' : ''}`}>
                        {formatLakhsFromInr(figure.profitInr)}
                        {figure.profitInr < 0 ? ' · Loss' : ''}
                      </span>
                      {figure.marginPct !== null ? (
                        <span className="cell-sub num">{formatPercent(figure.marginPct)} margin</span>
                      ) : null}
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td data-label="Profit change">
                  {figure.hasAccounts && figure.profitChange
                    ? changeText(figure.profitChange.label, figure.profitChange.dependsOnAssumption)
                    : '—'}
                </td>
                <td data-label="Notes" className="value-table-notes">
                  {notes.length > 0 ? notes.join(' ') : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Core charts. Revenue and profit are two aligned column charts with separate
 * vertical scales, the same year slots and the same left and right margins.
 * Revenue is the only chart element besides the headline that uses the gradient.
 */
export function FinancialChart({ story }: FinancialChartProps) {
  const { ref: chartRef, inView, reducedMotion } = useInView<HTMLDivElement>();
  const animate = inView && !reducedMotion;

  const data = useMemo(() => story.figures.map(toChartDatum), [story.figures]);

  const scales = useMemo(() => {
    const revenueValues = data
      .map((item) => item.revenueLakh)
      .filter((value): value is number => value !== null);
    const profitValues = data
      .map((item) => item.profitLakh)
      .filter((value): value is number => value !== null);
    return {
      revenue: buildScale(revenueValues),
      profit: buildScale(profitValues),
    };
  }, [data]);

  const hasAssumedYear = data.some((item) => item.unitAdjusted);
  const missingYears = data
    .filter((item) => !item.hasAccounts && !item.isHorizon)
    .map((item) => item.shortLabel);
  const horizonYear = data.find((item) => item.isHorizon)?.shortLabel ?? null;
  const assumedLabels = data
    .filter((item) => item.unitAdjusted)
    .map((item) => formatFyLabel(item.financialYear));
  const xInterval: number | 'preserveStartEnd' = data.length > 14 ? 'preserveStartEnd' : 0;

  const revenueAria = `Revenue columns in lakh of rupees from ${data[0]?.shortLabel ?? ''} to ${data[data.length - 1]?.shortLabel ?? ''}. Scale 0 to ${formatNumber(scales.revenue.domain[1], 0)} lakh. Missing years are empty pale slots.${hasAssumedYear ? ` ${assumedLabels.join(', ')} is hatched because its unit is assumed to be crores.` : ''}`;
  const profitAria = `Profit columns in lakh of rupees from ${data[0]?.shortLabel ?? ''} to ${data[data.length - 1]?.shortLabel ?? ''}, on their own scale from ${formatNumber(scales.profit.domain[0], 0)} to ${formatNumber(scales.profit.domain[1], 0)} lakh. Losses fall below zero, are hatched and labelled. The exact values are in the table below.`;

  return (
    <section id="numbers" className="section charts-section" aria-labelledby="charts-heading">
      <div className="shell">
        <SectionHeader
          number="03"
          eyebrow="The numbers, year by year"
          headingId="charts-heading"
          title="Two charts, one year-by-year line-up."
          lede="Revenue and profit share the same year slots but keep separate vertical scales. An empty pale column means nothing was filed for that year, not zero."
        />

        <div className="charts-grid">
          <div className="chart-card" ref={chartRef}>
            <header className="chart-card-head">
              <div>
                <p className="chart-kicker">Columns aligned by financial year</p>
                <h3 className="chart-title">Revenue and profit</h3>
              </div>
              <p className="chart-unit">
                <span className="num">₹ lakh</span> on both axes
              </p>
            </header>

            <div className="chart-block">
              <div className="chart-block-head">
                <h4>Revenue</h4>
                <p>
                  Own scale:{' '}
                  <span className="num">
                    {formatNumber(scales.revenue.domain[0], 0)} to{' '}
                    {formatNumber(scales.revenue.domain[1], 0)} lakh
                  </span>
                </p>
              </div>
              <div className="chart-frame" role="img" aria-label={revenueAria}>
                <ResponsiveContainer width="100%" height={278}>
                  <BarChart
                    key={animate ? 'revenue-animate' : 'revenue-still'}
                    data={data}
                    margin={CHART_MARGIN}
                    barCategoryGap="20%"
                  >
                    <defs>
                      <linearGradient id={REVENUE_GRADIENT_ID} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor={PLUM.plum900} />
                        <stop offset="61.8%" stopColor={PLUM.plum700} />
                        <stop offset="100%" stopColor={PLUM.plum500} />
                      </linearGradient>
                      <pattern
                        id={REVENUE_HATCH_ID}
                        patternUnits="userSpaceOnUse"
                        width="7"
                        height="7"
                        patternTransform="rotate(45)"
                      >
                        <rect width="2.4" height="7" fill={PLUM.white} fillOpacity="0.48" />
                      </pattern>
                    </defs>

                    <CartesianGrid vertical={false} stroke="rgba(42,16,56,0.10)" strokeDasharray="2 5" />
                    <XAxis
                      dataKey="shortLabel"
                      height={48}
                      interval={xInterval}
                      tickLine={false}
                      axisLine={{ stroke: 'rgba(42,16,56,0.20)' }}
                      tick={(props: XAxisTickContentProps) => <YearTick {...props} data={data} />}
                    />
                    <YAxis
                      width={Y_AXIS_WIDTH}
                      domain={scales.revenue.domain}
                      ticks={scales.revenue.ticks}
                      interval={0}
                      tickLine={false}
                      axisLine={false}
                      tick={AXIS_TICK_STYLE}
                      tickFormatter={(value: number) => axisValueLabel(value)}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(42,16,56,0.05)' }}
                      wrapperStyle={{ outline: 'none', zIndex: 10 }}
                      content={(props) => <ChartTooltip {...props} mode="revenue" />}
                    />
                    <Bar
                      dataKey="revenueLakh"
                      name="Revenue"
                      maxBarSize={44}
                      background={{ fill: PLUM.plum100, fillOpacity: 0.68 }}
                      shape={(props: BarShapeProps) => <RevenueBarShape {...props} />}
                      activeBar={false}
                      isAnimationActive={animate}
                      animationDuration={600}
                      animationEasing="ease-out"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="chart-block chart-block--profit">
              <div className="chart-block-head">
                <h4>Profit</h4>
                <p>
                  Own scale:{' '}
                  <span className="num">
                    {formatNumber(scales.profit.domain[0], 0)} to{' '}
                    {formatNumber(scales.profit.domain[1], 0)} lakh
                  </span>
                </p>
              </div>
              <div className="chart-frame" role="img" aria-label={profitAria}>
                <ResponsiveContainer width="100%" height={244}>
                  <BarChart
                    key={animate ? 'profit-animate' : 'profit-still'}
                    data={data}
                    margin={CHART_MARGIN}
                    barCategoryGap="20%"
                  >
                    <defs>
                      <pattern
                        id={LOSS_HATCH_ID}
                        patternUnits="userSpaceOnUse"
                        width="7"
                        height="7"
                        patternTransform="rotate(-45)"
                      >
                        <rect width="7" height="7" fill={PLUM.plum100} />
                        <rect width="2.4" height="7" fill={PLUM.plum500} fillOpacity="0.85" />
                      </pattern>
                      <pattern
                        id={ASSUMED_HATCH_ID}
                        patternUnits="userSpaceOnUse"
                        width="7"
                        height="7"
                        patternTransform="rotate(45)"
                      >
                        <rect width="7" height="7" fill={PLUM.plum700} />
                        <rect width="2.2" height="7" fill={PLUM.white} fillOpacity="0.46" />
                      </pattern>
                    </defs>

                    <CartesianGrid vertical={false} stroke="rgba(42,16,56,0.10)" strokeDasharray="2 5" />
                    <XAxis
                      dataKey="shortLabel"
                      height={48}
                      interval={xInterval}
                      tickLine={false}
                      axisLine={{ stroke: 'rgba(42,16,56,0.20)' }}
                      tick={(props: XAxisTickContentProps) => <YearTick {...props} data={data} />}
                    />
                    <YAxis
                      width={Y_AXIS_WIDTH}
                      domain={scales.profit.domain}
                      ticks={scales.profit.ticks}
                      interval={0}
                      tickLine={false}
                      axisLine={false}
                      tick={AXIS_TICK_STYLE}
                      tickFormatter={(value: number) => axisValueLabel(value)}
                    />
                    <ReferenceLine y={0} stroke="rgba(42,16,56,0.34)" strokeWidth={1.2} />
                    <Tooltip
                      cursor={{ fill: 'rgba(42,16,56,0.05)' }}
                      wrapperStyle={{ outline: 'none', zIndex: 10 }}
                      content={(props) => <ChartTooltip {...props} mode="profit" />}
                    />
                    <Bar
                      dataKey="profitLakh"
                      name="Profit"
                      maxBarSize={44}
                      background={{ fill: PLUM.plum100, fillOpacity: 0.68 }}
                      shape={(props: BarShapeProps) => <ProfitBarShape {...props} />}
                      activeBar={false}
                      isAnimationActive={animate}
                      animationDuration={600}
                      animationEasing="ease-out"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="chart-caption">
                <span className="chart-caption-mark" aria-hidden="true" />
                Hatched columns: {hasAssumedYear ? `${assumedLabels.join(', ')} has unit assumed: crores` : 'loss years'}
                {hasAssumedYear && data.some((item) => item.unitAdjusted && (item.profitLakh ?? 0) < 0)
                  ? '; losses are hatched below zero and labelled'
                  : '; losses are hatched below zero and labelled “Loss”'}.
              </p>
            </div>

            <ul className="chart-year-notes" aria-label="Notes on individual years">
              {data
                .filter((item) => item.tickNote !== null)
                .map((item) => (
                  <li key={item.financialYear}>
                    <span className="chart-year-note-year num">{item.shortLabel}</span>
                    <span>
                      {!item.hasAccounts
                        ? item.isHorizon
                          ? 'nothing filed for this year yet'
                          : 'no accounts filed; slot left empty'
                        : item.unitAdjusted
                          ? 'unit assumed: crores; hatched and marked *'
                          : 'partial first year'}
                    </span>
                  </li>
                ))}
            </ul>

            <ChartLegend
              hasAssumedYear={hasAssumedYear}
              missingYears={missingYears}
              horizonYear={horizonYear}
            />

            <ValueTable figures={story.figures} />
          </div>

          <aside className="chart-aside" aria-label="Reading the charts">
            <div className="aside-card">
              <p className="eyebrow eyebrow--tight">Reading the two scales</p>
              <h3 className="aside-title">Same years. Different heights.</h3>
              <p className="aside-copy">
                Both charts use the same slot for each financial year, so a year lines up from
                revenue to profit. The vertical scales are separate: revenue starts at zero and
                climbs to {formatNumber(scales.revenue.domain[1], 0)} lakh, while profit runs from{' '}
                {formatNumber(scales.profit.domain[0], 0)} to{' '}
                {formatNumber(scales.profit.domain[1], 0)} lakh.
              </p>
              <dl className="scale-list">
                <div>
                  <dt>Revenue scale</dt>
                  <dd className="num">
                    {formatNumber(scales.revenue.domain[0], 0)} –{' '}
                    {formatNumber(scales.revenue.domain[1], 0)} lakh
                  </dd>
                </div>
                <div>
                  <dt>Profit scale</dt>
                  <dd className="num">
                    {formatNumber(scales.profit.domain[0], 0)} –{' '}
                    {formatNumber(scales.profit.domain[1], 0)} lakh
                  </dd>
                </div>
                <div>
                  <dt>Zero line</dt>
                  <dd>Drawn across the profit chart; losses fall below it</dd>
                </div>
              </dl>
              <p className="aside-fine">
                Hover or tap a column for its exact value, both changes and any unit note. The full
                table below the charts carries the same figures.
              </p>
            </div>

            <MarginChart story={story} />
          </aside>
        </div>

        <WaterfallChart story={story} />
      </div>
    </section>
  );
}
