import type { YearFigure } from '../types/filing';

interface SparklineProps {
  figures: YearFigure[];
  metric: 'revenue' | 'profit';
  tone?: 'light' | 'dark';
}

interface SparkPoint {
  index: number;
  lakh: number;
}

const VIEW_W = 240;
const VIEW_H = 56;
const PAD_X = 4;
const PAD_Y = 8;

function buildRuns(points: Array<SparkPoint | null>): SparkPoint[][] {
  const runs: SparkPoint[][] = [];
  let current: SparkPoint[] = [];
  for (const point of points) {
    if (point) {
      current.push(point);
    } else if (current.length > 0) {
      runs.push(current);
      current = [];
    }
  }
  if (current.length > 0) runs.push(current);
  return runs;
}

/**
 * A small, non-interactive line for a figure card. Missing years break the
 * line instead of being bridged, and the sparkline never carries the page's
 * gradient (that belongs to the headline and revenue columns only).
 */
export function Sparkline({ figures, metric, tone = 'light' }: SparklineProps) {
  if (figures.length < 2) return null;

  const raw = figures.map((figure) => {
    const inr = metric === 'revenue' ? figure.revenueInr : figure.profitInr;
    return inr === null ? null : inr / 100_000;
  });
  const present = raw.filter((value): value is number => value !== null);
  if (present.length === 0) return null;

  let min = Math.min(...present);
  let max = Math.max(...present);
  if (metric === 'profit') {
    // Keep zero in view for profit so a loss reads as a loss.
    min = Math.min(min, 0);
    max = Math.max(max, 0);
  }
  if (min === max) {
    min -= 1;
    max += 1;
  }

  const xAt = (index: number): number =>
    PAD_X + (figures.length <= 1 ? 0.5 : index / (figures.length - 1)) * (VIEW_W - PAD_X * 2);
  const yAt = (value: number): number =>
    PAD_Y + ((max - value) / (max - min)) * (VIEW_H - PAD_Y * 2);

  const zeroY = min < 0 && max > 0 ? yAt(0) : null;
  const baseY = zeroY ?? VIEW_H - PAD_Y;
  const points: Array<SparkPoint | null> = raw.map((value, index) =>
    value === null ? null : { index, lakh: value },
  );
  const runs = buildRuns(points);
  const gaps = points
    .map((point, index) => (point === null ? index : -1))
    .filter((index) => index >= 0);

  let lastPoint: SparkPoint | null = null;
  for (let index = points.length - 1; index >= 0; index -= 1) {
    const point = points[index];
    if (point) {
      lastPoint = point;
      break;
    }
  }

  return (
    <svg
      className={`sparkline sparkline--${tone}`}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      {zeroY !== null ? (
        <line
          className="spark-zero"
          x1={PAD_X}
          x2={VIEW_W - PAD_X}
          y1={zeroY}
          y2={zeroY}
        />
      ) : null}

      {gaps.map((index) => (
        <line
          key={`gap-${index}`}
          className="spark-gap"
          x1={xAt(index)}
          x2={xAt(index)}
          y1={PAD_Y}
          y2={VIEW_H - PAD_Y}
        />
      ))}

      {runs.map((run) => {
        const linePath = run
          .map((point, index) => {
            const command = index === 0 ? 'M' : 'L';
            return `${command}${xAt(point.index).toFixed(1)} ${yAt(point.lakh).toFixed(1)}`;
          })
          .join(' ');

        if (run.length === 1) {
          const point = run[0];
          return (
            <circle
              key={`single-${point.index}`}
              className="spark-dot"
              cx={xAt(point.index)}
              cy={yAt(point.lakh)}
              r={2.6}
            />
          );
        }

        const first = run[0];
        const last = run[run.length - 1];
        const areaPath = `${linePath} L${xAt(last.index).toFixed(1)} ${baseY.toFixed(1)} L${xAt(first.index).toFixed(1)} ${baseY.toFixed(1)} Z`;

        return (
          <g key={`run-${first.index}`}>
            <path className="spark-area" d={areaPath} />
            <path className="spark-line" d={linePath} />
          </g>
        );
      })}

      {lastPoint ? (
        <circle
          className="spark-dot"
          cx={xAt(lastPoint.index)}
          cy={yAt(lastPoint.lakh)}
          r={3.4}
        />
      ) : null}
    </svg>
  );
}
