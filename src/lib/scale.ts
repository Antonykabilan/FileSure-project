/**
 * Small axis helper for the column charts. It uses filed values only, always
 * includes zero and produces evenly spaced, readable ticks.
 */

export interface AxisScale {
  domain: [number, number];
  ticks: number[];
}

/** Round a raw step up to a readable 1/1.5/2/2.5/3/4/5/6/8 × 10^n step. */
export function niceStep(rawStep: number): number {
  if (!Number.isFinite(rawStep) || rawStep <= 0) return 1;
  const exponent = Math.floor(Math.log10(rawStep));
  const fraction = rawStep / 10 ** exponent;
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const nice = steps.find((step) => fraction <= step + 1e-9) ?? 10;
  return nice * 10 ** exponent;
}

/** Build a tidy zero-including scale with about four intervals. */
export function buildScale(values: number[]): AxisScale {
  if (values.length === 0) return { domain: [0, 1], ticks: [0, 1] };
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min;
  const step = niceStep(span > 0 ? span / 4 : 1);
  const lower = Math.floor(min / step + 1e-9) * step;
  const rawUpper = Math.ceil(max / step - 1e-9) * step;
  const upper = rawUpper === lower ? lower + step : rawUpper;
  const intervals = Math.round((upper - lower) / step);
  const ticks: number[] = [];
  for (let index = 0; index <= intervals; index += 1) {
    ticks.push(Number((lower + index * step).toPrecision(12)));
  }
  return { domain: [lower, upper], ticks };
}
