import type { FiscalYear } from './filing';

/** A check click asks the timeline to scroll to a year and flash it. */
export interface TimelineHighlight {
  year: FiscalYear;
  tick: number;
}
