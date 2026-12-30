import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TooltipContentProps } from 'recharts';
import { PLUM } from '../constants';
import { useInView } from '../hooks/useInView';
import { formatFyLabel, formatPercent } from '../lib/format';
import type { Story } from '../types/filing';

interface MarginChartProps {
  story: Story;
}

interface MarginDatum {
  financialYear: string;
  shortLabel: string;
  marginPct: number | null;
  hasAccounts: boolean;
  isHorizon: boolean;
  isPartialFirstYear: boolean;
  unitAdjusted: boolean;
}

function MarginTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload as MarginDatum | undefined;
  if (!datum) return null;

  return (
    <div className="chart-tooltip chart-tooltip--small">
      <div className="chart-tooltip-head">
        <span className="chart-tooltip-year">{formatFyLabel(datum.financialYear)}</span>
        {datum.unitAdjusted ? <span className="tt-tag">Assumed unit</span> : null}
      </div>
      {datum.marginPct === null ? (
        <p className="chart-tooltip-empty">
          {datum.isHorizon
            ? 'Nothing is filed for this year yet.'
            : 'No accounts, so no margin can be calculated.'}
        </p>
      ) : (
        <>
          <p className="chart-tooltip-value num">{formatPercent(datum.marginPct)} margin</p>
          <p className="chart-tooltip-sub">Profit ÷ revenue for the year</p>
          {datum.unitAdjusted ? (
            <p className="chart-tooltip-note">
              Unit assumed: crores; both profit and revenue are ×100 here.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

/** Optional chart 2: profit margin line, with missing years left unconnected. */
export function MarginChart({ story }: MarginChartProps) {
  const { ref, inView, reducedMotion } = useInView<HTMLDivElement>();
  const animate = inView && !reducedMotion;

  const data = useMemo<MarginDatum[]>(
    () =>
      story.figures.map((figure) => ({
        financialYear: figure.financialYear,
        shortLabel: figure.shortLabel,
        marginPct: figure.marginPct,
        hasAccounts: figure.hasAccounts,
        isHorizon: figure.isHorizon,
        isPartialFirstYear: figure.isPartialFirstYear,
        unitAdjusted: figure.unitAdjusted,
      })),
    [story.figures],
  );

  const values = data
    .map((datum) => datum.marginPct)
    .filter((value): value is number => value !== null);

  const domain = useMemo<[number, number]>(() => {
    if (values.length === 0) return [-5, 5];
    const min = Math.min(0, ...values);
    const max = Math.max(0, ...values);
    const lower = Math.floor((min - 2) / 5) * 5;
    const upper = Math.ceil((max + 2) / 5) * 5;
    return [lower, upper === lower ? lower + 5 : upper];
  }, [values]);

  if (values.length === 0) return null;

  const assumedYears = data
    .filter((datum) => datum.unitAdjusted)
    .map((datum) => formatFyLabel(datum.financialYear));
  const ariaLabel = `Profit margin by financial year, from ${formatPercent(domain[0], 0)} to ${formatPercent(domain[1], 0)}. Missing years break the line and are never joined.`;

  return (
    <div ref={ref} className="aside-card margin-card">
      <p className="eyebrow eyebrow--tight">Profit margin</p>
      <h3 className="aside-title">Margin, where both figures are filed.</h3>
      <p className="aside-copy">
        Profit as a share of revenue. A missing year breaks the line; it is never joined across a
        gap.
      </p>

      <div className="margin-chart" role="img" aria-label={ariaLabel}>
        <ResponsiveContainer width="100%" height={196}>
          <LineChart
            key={animate ? 'margin-animate' : 'margin-still'}
            data={data}
            margin={{ top: 14, right: 8, left: 0, bottom: 0 }}
          >
            <CartesianGrid vertical={false} stroke="rgba(42,16,56,0.10)" strokeDasharray="2 5" />
            <XAxis
              dataKey="shortLabel"
              height={30}
              interval={data.length > 10 ? 'preserveStartEnd' : 0}
              padding={{ left: 12, right: 12 }}
              tickLine={false}
              axisLine={{ stroke: 'rgba(42,16,56,0.20)' }}
              tick={{ fill: PLUM.muted, fontSize: 10.5, fontWeight: 500 }}
              tickMargin={6}
            />
            <YAxis
              width={42}
              domain={domain}
              tickCount={5}
              tickLine={false}
              axisLine={false}
              tick={{ fill: PLUM.muted, fontSize: 11.5, fontWeight: 500 }}
              tickFormatter={(value: number) => formatPercent(value, 0)}
            />
            <ReferenceLine y={0} stroke="rgba(42,16,56,0.34)" strokeWidth={1.2} />
            <Tooltip
              cursor={{ stroke: 'rgba(42,16,56,0.22)', strokeWidth: 1 }}
              wrapperStyle={{ outline: 'none', zIndex: 10 }}
              content={(props) => <MarginTooltip {...props} />}
            />
            <Line
              type="linear"
              dataKey="marginPct"
              name="Profit margin"
              stroke={PLUM.plum700}
              strokeWidth={2.6}
              connectNulls={false}
              dot={{ r: 2.8, fill: PLUM.plum700, strokeWidth: 0 }}
              activeDot={{ r: 4.6, fill: PLUM.plum900, stroke: PLUM.white, strokeWidth: 2 }}
              isAnimationActive={animate}
              animationDuration={600}
              animationEasing="ease-out"
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <p className="aside-fine">
        {assumedYears.length > 0
          ? `The point for ${assumedYears.join(', ')} depends on the assumed unit: profit and revenue are both multiplied by 100, so the margin is unchanged by the assumption.`
          : 'The line uses only filed accounts and never bridges a missing year.'}
      </p>
    </div>
  );
}
