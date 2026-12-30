import { Minus, TrendingUp, Users } from 'lucide-react';
import {
  formatFyLabel,
  formatFyShort,
  formatLakhsFromInr,
  formatPercent,
} from '../lib/format';
import type {
  GrowthKpi,
  ProfitChange,
  RevenueChange,
  Story,
  YearFigure,
} from '../types/filing';
import { SectionHeader } from './SectionHeader';
import { Sparkline } from './Sparkline';

interface KpiCardsProps {
  story: Story;
}

function joinWords(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function assumedMark(change: RevenueChange | ProfitChange | null): string {
  return change?.dependsOnAssumption ? ' *' : '';
}

function previousOf(figures: YearFigure[], financialYear: string | null | undefined): YearFigure | null {
  if (!financialYear) return null;
  const index = figures.findIndex((figure) => figure.financialYear === financialYear);
  return index > 0 ? figures[index - 1] : null;
}

function revenueCaption(change: RevenueChange | null, previous: YearFigure | null): string {
  if (!change) return 'First accounts year on file.';
  if (change.kind === 'not-calculated') return change.label;
  if (!previous) return change.label;
  const partial = previous.isPartialFirstYear ? ' (a partial year)' : '';
  return `${change.label} from ${formatFyShort(previous.financialYear)}${partial}${assumedMark(change)}`;
}

function profitChangeText(change: ProfitChange | null, previous: YearFigure | null): string {
  if (!change) return 'No prior year to compare.';
  if (change.kind === 'not-calculated') return change.label;
  const mark = assumedMark(change);
  if (!previous) return `${change.label}${mark}`;
  const partial = previous.isPartialFirstYear ? ' (a partial year)' : '';
  return `${change.label} from ${formatFyShort(previous.financialYear)}${partial}${mark}`;
}

function growthPeriodText(growth: GrowthKpi): string {
  if (!growth.baseYear || !growth.endYear || !growth.periods) {
    return 'Compound yearly growth from the first full year.';
  }
  const years = `${growth.periods} ${growth.periods === 1 ? 'year' : 'years'}`;
  return `Compound yearly growth, ${formatFyLabel(growth.baseYear)} to ${formatFyLabel(growth.endYear)} · ${years}`;
}

export function KpiCards({ story }: KpiCardsProps) {
  const { latestRevenue, latestProfit, revenueGrowth, directors } = story.kpis;
  const previousRevenue = previousOf(story.figures, latestRevenue?.financialYear);
  const previousProfit = previousOf(story.figures, latestProfit?.financialYear);
  const assumedYears = story.figures
    .filter((figure) => figure.unitAdjusted)
    .map((figure) => formatFyLabel(figure.financialYear));
  const partialYear = story.figures.find((figure) => figure.isPartialFirstYear);

  const revenueIsDown =
    latestRevenue?.change?.kind === 'change' && latestRevenue.change.direction === 'fall';
  const profitChange = latestProfit?.change ?? null;
  const profitIsLoss = latestProfit !== null && latestProfit.profitInr < 0;

  return (
    <section className="section kpi-section" aria-labelledby="figures-heading">
      <div className="shell">
        <SectionHeader
          number="01"
          eyebrow="The minute"
          headingId="figures-heading"
          title="Four figures that tell you where things stand."
          lede="The latest accounts set the starting point. Every number comes from a filing; gaps and assumptions stay visible beside the figure they affect."
        />

        <div className="kpi-grid">
          <article className="kpi-card kpi-card--lead" aria-labelledby="kpi-revenue-label">
            <header className="kpi-head">
              <h3 id="kpi-revenue-label" className="kpi-label">
                Latest revenue
              </h3>
              {latestRevenue ? (
                <span className="kpi-year">{formatFyLabel(latestRevenue.financialYear)}</span>
              ) : null}
            </header>
            {latestRevenue ? (
              <>
                <p className="kpi-value num">{formatLakhsFromInr(latestRevenue.amountInr)}</p>
                <p className="kpi-caption">
                  {revenueIsDown ? (
                    <span className="kpi-trend" aria-hidden="true">
                      <Minus size={14} strokeWidth={2.4} />
                    </span>
                  ) : null}
                  <span>{revenueCaption(latestRevenue.change, previousRevenue)}</span>
                </p>
                {latestRevenue.unitAdjusted && latestRevenue.unitLabel ? (
                  <p className="kpi-flag">{latestRevenue.unitLabel}</p>
                ) : null}
                <div className="kpi-spark">
                  <Sparkline figures={story.figures} metric="revenue" tone="dark" />
                </div>
                <p className="kpi-foot">Revenue in lakh · dashed mark is a year with no accounts</p>
              </>
            ) : (
              <p className="kpi-empty">No revenue figure is available.</p>
            )}
          </article>

          <article className="kpi-card" aria-labelledby="kpi-profit-label">
            <header className="kpi-head">
              <h3 id="kpi-profit-label" className="kpi-label">
                Latest profit
              </h3>
              {latestProfit ? (
                <span className="kpi-year">{formatFyLabel(latestProfit.financialYear)}</span>
              ) : null}
            </header>
            {latestProfit ? (
              <>
                <p className={`kpi-value num${profitIsLoss ? ' kpi-value--loss' : ''}`}>
                  {profitIsLoss ? 'Loss of ' : ''}
                  {formatLakhsFromInr(Math.abs(latestProfit.profitInr))}
                </p>
                <p className="kpi-caption">
                  <span>
                    {latestProfit.marginPct !== null
                      ? `${formatPercent(latestProfit.marginPct)} margin`
                      : 'Margin unavailable'}
                  </span>
                  <span className="kpi-dot" aria-hidden="true">
                    ·
                  </span>
                  <span>{profitChangeText(profitChange, previousProfit)}</span>
                </p>
                {latestProfit.unitAdjusted && latestProfit.unitLabel ? (
                  <p className="kpi-flag">{latestProfit.unitLabel}</p>
                ) : null}
                <div className="kpi-spark">
                  <Sparkline figures={story.figures} metric="profit" tone="light" />
                </div>
                <p className="kpi-foot">
                  Profit in lakh · margin is profit ÷ revenue · line below zero is a loss
                </p>
              </>
            ) : (
              <p className="kpi-empty">No profit figure is available.</p>
            )}
          </article>

          <article className="kpi-card kpi-card--tint" aria-labelledby="kpi-growth-label">
            <header className="kpi-head">
              <h3 id="kpi-growth-label" className="kpi-label">
                Yearly revenue growth
              </h3>
              {revenueGrowth.baseYear ? (
                <span className="kpi-year">since {formatFyShort(revenueGrowth.baseYear)}</span>
              ) : null}
            </header>
            {revenueGrowth.available && revenueGrowth.pct !== null ? (
              <>
                <p className="kpi-value num">{formatPercent(revenueGrowth.pct)} a year</p>
                <p className="kpi-caption">
                  <span className="kpi-trend" aria-hidden="true">
                    <TrendingUp size={14} strokeWidth={2.4} />
                  </span>
                  <span>{growthPeriodText(revenueGrowth)}</span>
                </p>
                <ul className="kpi-tags" aria-label="Caveats for the growth figure">
                  {revenueGrowth.spansGap ? (
                    <li>
                      <span className="tag-dot" aria-hidden="true" />
                      Spans a missing year; no yearly growth is shown across the gap
                    </li>
                  ) : null}
                  {revenueGrowth.dependsOnAssumption ? (
                    <li>
                      <span className="tag-dot" aria-hidden="true" />
                      Depends on the assumed unit *
                    </li>
                  ) : null}
                  {!revenueGrowth.spansGap && !revenueGrowth.dependsOnAssumption ? (
                    <li>
                      <span className="tag-dot" aria-hidden="true" />
                      Calculated only from filed accounts
                    </li>
                  ) : null}
                </ul>
                <p className="kpi-foot">A compound rate, not a forecast · starts after the partial first year</p>
              </>
            ) : (
              <>
                <p className="kpi-value kpi-value--text">Not available</p>
                <p className="kpi-caption">{revenueGrowth.unavailableReason}</p>
                <p className="kpi-foot">A growth rate needs two filed years with positive revenue.</p>
              </>
            )}
          </article>

          <article className="kpi-card" aria-labelledby="kpi-directors-label">
            <header className="kpi-head">
              <h3 id="kpi-directors-label" className="kpi-label">
                Directors
              </h3>
              <span className="kpi-icon" aria-hidden="true">
                <Users size={18} strokeWidth={2} />
              </span>
            </header>
            <p className="kpi-value num">{directors.count}</p>
            <p className="kpi-caption kpi-caption--names">
              {directors.names.length > 0 ? joinWords(directors.names) : 'No current director on file'}
            </p>
            <div className="kpi-board-note">
              {directors.latestChange ? (
                <p>{directors.latestChange}</p>
              ) : (
                <p>No director change is recorded in this file.</p>
              )}
              {story.people.directors.former.length > 0 ? (
                <p className="kpi-former">
                  Also on file as former:{' '}
                  {story.people.directors.former.map((person) => person.name).join(', ')}
                </p>
              ) : null}
            </div>
            <p className="kpi-foot">Board after the latest director filing in this file</p>
          </article>
        </div>

        {assumedYears.length > 0 || partialYear ? (
          <div className="kpi-footnotes">
            {assumedYears.length > 0 ? (
              <p>
                <span className="mark" aria-hidden="true">
                  *
                </span>{' '}
                <strong>Unit assumed: crores</strong> for {joinWords(assumedYears)}. Its revenue and
                profit are multiplied by 100; the filed values stay visible in the timeline and
                filing list. Growth marked * depends on that assumption.
              </p>
            ) : null}
            {partialYear ? (
              <p>
                <strong>{formatFyLabel(partialYear.financialYear)} was a partial first year.</strong>{' '}
                Growth from it is labelled where shown, and the yearly growth figure starts at the
                first full year.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
