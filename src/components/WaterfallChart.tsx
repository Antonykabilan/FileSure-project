import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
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
import { useInView } from '../hooks/useInView';
import { formatLakhsFromInr, formatNumber } from '../lib/format';
import { buildScale } from '../lib/scale';
import type { Story, WaterfallStep } from '../types/filing';

interface WaterfallChartProps {
  story: Story;
}

const WF_ASSUMED_HATCH_ID = 'fs-waterfall-assumed-hatch';
const WF_LOSS_HATCH_ID = 'fs-waterfall-loss-hatch';

function deltaText(deltaLakh: number): string {
  const amount = formatLakhsFromInr(deltaLakh * 100_000);
  return deltaLakh > 0 ? `+${amount}` : amount;
}

function WaterfallBarShape(props: BarShapeProps) {
  const step = props.payload as WaterfallStep | undefined;
  if (!step || step.barLakh <= 0) return null;
  const { x, y, width, height } = props;
  if (width <= 0 || height <= 0) return null;

  let fill: string = PLUM.plum700;
  if (step.kind === 'start') fill = PLUM.plum700;
  else if (step.kind === 'end') fill = PLUM.plum900;
  else if (step.isLoss) fill = `url(#${WF_LOSS_HATCH_ID})`;
  else if (step.dependsOnAssumption) fill = `url(#${WF_ASSUMED_HATCH_ID})`;

  return <rect x={x} y={y} width={width} height={height} fill={fill} />;
}

function WaterfallTick({
  x,
  y,
  payload,
  data,
}: XAxisTickContentProps & { data: WaterfallStep[] }) {
  const step = data.find((item) => item.key === payload?.value);
  if (!step) return null;
  const label = `${step.label}${step.dependsOnAssumption ? '*' : ''}`;
  const note = step.isTwoYearStep ? '2-year step' : null;

  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} y={13} textAnchor="middle" className="chart-tick-label wf-tick-label">
        {label}
      </text>
      {note ? (
        <text x={0} y={27} textAnchor="middle" className="chart-tick-note chart-tick-note--flag">
          {note}
        </text>
      ) : null}
    </g>
  );
}

function WaterfallTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const step = payload[0]?.payload as WaterfallStep | undefined;
  if (!step) return null;

  const isPoint = step.kind === 'start' || step.kind === 'end';
  const value = isPoint
    ? formatLakhsFromInr(step.endLakh * 100_000)
    : step.deltaLakh !== null
      ? deltaText(step.deltaLakh)
      : '—';

  return (
    <div className="chart-tooltip chart-tooltip--small">
      <div className="chart-tooltip-head">
        <span className="chart-tooltip-year">
          {step.kind === 'start'
            ? `Starting point · ${step.label}`
            : step.kind === 'end'
              ? 'Latest filed revenue'
              : `Revenue move · ${step.label}`}
        </span>
        {step.isTwoYearStep ? <span className="tt-tag">Two-year step</span> : null}
        {step.dependsOnAssumption ? <span className="tt-tag">Assumed unit</span> : null}
      </div>
      <p className="chart-tooltip-value num">{value}</p>
      <p className="chart-tooltip-sub">{step.caption}</p>
      {step.isTwoYearStep ? (
        <p className="chart-tooltip-note">
          A missing year falls inside this step. It covers more than one year and is not an annual
          growth rate.
        </p>
      ) : null}
      {step.dependsOnAssumption ? (
        <p className="chart-tooltip-note">
          Depends on a year with unit assumed: crores (*).
        </p>
      ) : null}
    </div>
  );
}

/**
 * Optional chart 3: waterfall of revenue moves between filed years, starting
 * at the first full year. A gap produces one labelled multi-year step.
 */
export function WaterfallChart({ story }: WaterfallChartProps) {
  const { ref, inView, reducedMotion } = useInView<HTMLDivElement>();
  const animate = inView && !reducedMotion;

  const steps = useMemo(
    () =>
      story.waterfall.map((step) => ({
        ...step,
        base: step.baseLakh,
        bar: step.barLakh,
      })),
    [story.waterfall],
  );

  if (steps.length < 3) return null;

  const start = steps[0];
  const end = steps[steps.length - 1];
  const twoYearSteps = steps.filter((step) => step.isTwoYearStep);
  const assumedSteps = steps.filter((step) => step.dependsOnAssumption && step.kind !== 'end');
  const scale = buildScale(steps.map((step) => step.endLakh));
  const xInterval: number | 'preserveStartEnd' = steps.length > 12 ? 'preserveStartEnd' : 0;

  const ariaLabel = `Waterfall of revenue moves from ${start.label} at ${formatLakhsFromInr(start.endLakh * 100_000)} to ${end.label} at ${formatLakhsFromInr(end.endLakh * 100_000)}. Each floating bar is one move between filed years.${twoYearSteps.length > 0 ? ' Steps labelled two-year step cover a missing year and are not annual growth rates.' : ''}`;

  return (
    <div ref={ref} className="waterfall-panel">
      <div className="waterfall-main">
        <header className="waterfall-head">
          <div>
            <p className="chart-kicker">The climb, step by step</p>
            <h3 className="chart-title">How revenue moved between filed years</h3>
          </div>
          <p className="chart-unit">
            <span className="num">₹ lakh</span> on the vertical scale
          </p>
        </header>
        <p className="waterfall-lede">
          Each floating bar is one move. The first and last bars are revenue at those points. Where
          a year is missing, the jump to the next filed year is one labelled step, not an annual
          growth rate.
        </p>

        <div className="chart-frame" role="img" aria-label={ariaLabel}>
          <ResponsiveContainer width="100%" height={276}>
            <BarChart
              key={animate ? 'waterfall-animate' : 'waterfall-still'}
              data={steps}
              margin={{ top: 24, right: 4, left: 0, bottom: 0 }}
              barCategoryGap="28%"
            >
              <defs>
                <pattern
                  id={WF_ASSUMED_HATCH_ID}
                  patternUnits="userSpaceOnUse"
                  width="7"
                  height="7"
                  patternTransform="rotate(45)"
                >
                  <rect width="7" height="7" fill={PLUM.plum700} />
                  <rect width="2.2" height="7" fill={PLUM.white} fillOpacity="0.46" />
                </pattern>
                <pattern
                  id={WF_LOSS_HATCH_ID}
                  patternUnits="userSpaceOnUse"
                  width="7"
                  height="7"
                  patternTransform="rotate(-45)"
                >
                  <rect width="7" height="7" fill={PLUM.plum100} />
                  <rect width="2.4" height="7" fill={PLUM.plum500} fillOpacity="0.85" />
                </pattern>
              </defs>

              <CartesianGrid vertical={false} stroke="rgba(42,16,56,0.10)" strokeDasharray="2 5" />
              <XAxis
                dataKey="key"
                height={48}
                interval={xInterval}
                tickLine={false}
                axisLine={{ stroke: 'rgba(42,16,56,0.20)' }}
                tick={(props: XAxisTickContentProps) => <WaterfallTick {...props} data={steps} />}
              />
              <YAxis
                width={46}
                domain={scale.domain}
                ticks={scale.ticks}
                interval={0}
                tickLine={false}
                axisLine={false}
                tick={{ fill: PLUM.muted, fontSize: 11.5, fontWeight: 500 }}
                tickFormatter={(value: number) => formatNumber(value, 0)}
              />
              <Tooltip
                cursor={{ fill: 'rgba(42,16,56,0.05)' }}
                wrapperStyle={{ outline: 'none', zIndex: 10 }}
                content={(props) => <WaterfallTooltip {...props} />}
              />
              <Bar
                dataKey="base"
                stackId="climb"
                fill="transparent"
                activeBar={false}
                isAnimationActive={false}
              />
              <Bar
                dataKey="bar"
                name="Revenue move"
                stackId="climb"
                maxBarSize={44}
                background={{ fill: PLUM.plum100, fillOpacity: 0.45 }}
                shape={(props: BarShapeProps) => <WaterfallBarShape {...props} />}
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
          Solid plum: total or increase. Hatched plum: a year with unit assumed: crores. Hatched
          pale: a down-step.
        </p>
      </div>

      <aside className="waterfall-aside" aria-label="Waterfall notes">
        <p className="eyebrow eyebrow--tight">The steps that matter</p>
        <h4 className="waterfall-aside-title">Reading the climb</h4>
        <dl className="waterfall-facts">
          <div>
            <dt>Starting point</dt>
            <dd>
              <strong className="num">
                {start.label} · {formatLakhsFromInr(start.endLakh * 100_000)}
              </strong>
              <span>{start.caption}</span>
            </dd>
          </div>
          <div>
            <dt>Latest filed</dt>
            <dd>
              <strong className="num">
                {end.label} · {formatLakhsFromInr(end.endLakh * 100_000)}
              </strong>
              <span>{end.caption}</span>
            </dd>
          </div>
          {twoYearSteps.map((step) => (
            <div key={step.key}>
              <dt>Two-year step</dt>
              <dd>
                <strong className="num">
                  {step.label} · {step.deltaLakh !== null ? deltaText(step.deltaLakh) : '—'}
                </strong>
                <span>
                  {step.caption}. The total move over the gap, not an annual growth rate.
                </span>
              </dd>
            </div>
          ))}
          {assumedSteps.length > 0 ? (
            <div>
              <dt>Assumed unit *</dt>
              <dd>
                <strong>{assumedSteps.map((step) => step.label).join(', ')}</strong>
                <span>
                  These steps depend on the year with unit assumed: crores. The filed values stay
                  visible in the timeline and filing list.
                </span>
              </dd>
            </div>
          ) : null}
        </dl>
      </aside>
    </div>
  );
}
