import { useEffect, useState } from 'react';
import { CornerDownRight, Info } from 'lucide-react';
import { useInView } from '../hooks/useInView';
import {
  formatDate,
  formatFyLabel,
  formatLakhsFromInr,
  formatPercent,
  formatShares,
} from '../lib/format';
import type {
  ProfitChange,
  RevenueChange,
  Story,
  TimelineYear,
} from '../types/filing';
import type { TimelineHighlight } from '../types/ui';
import { SectionHeader } from './SectionHeader';

interface TimelineProps {
  story: Story;
  highlight: TimelineHighlight | null;
}

function revenueChangeLine(change: RevenueChange | null, previous: TimelineYear | null): string {
  if (!change) return 'First accounts year on file.';
  if (change.kind === 'not-calculated') return change.label;
  if (!previous) return `${change.label}${change.dependsOnAssumption ? ' *' : ''}`;
  const base = `${previous.shortLabel}${previous.isPartialFirstYear ? ' (partial)' : ''}`;
  return `${change.label} vs ${base}${change.dependsOnAssumption ? ' *' : ''}`;
}

function profitChangeLine(change: ProfitChange | null, previous: TimelineYear | null): string {
  if (!change) return 'First accounts year on file.';
  if (change.kind === 'not-calculated') return change.label;
  const mark = change.dependsOnAssumption ? ' *' : '';
  if (!previous) return `${change.label}${mark}`;
  const base = `${previous.shortLabel}${previous.isPartialFirstYear ? ' (partial)' : ''}`;
  return `${change.label} vs ${base}${mark}`;
}

function YearCard({
  year,
  previous,
  isFlash,
}: {
  year: TimelineYear;
  previous: TimelineYear | null;
  isFlash: boolean;
}) {
  const account = year.account;
  const isLoss = account !== null && account.profitInr < 0;
  const hasOtherRecords =
    year.annualReturn !== null || year.events.length > 0 || (account?.supersededIds.length ?? 0) > 0;

  return (
    <li
      id={`year-${year.financialYear}`}
      className={`timeline-year${isFlash ? ' is-flash' : ''}${!year.hasAccounts ? ' is-missing' : ''}`}
      tabIndex={-1}
    >
      <span
        className={`timeline-dot${!year.hasAccounts ? ' timeline-dot--empty' : ''}${account?.unitAdjusted ? ' timeline-dot--assumed' : ''}`}
        aria-hidden="true"
      />

      <article className="year-card">
        <header className="year-head">
          <div className="year-head-main">
            <h3 className="year-title">{formatFyLabel(year.financialYear)}</h3>
            <div className="year-badges">
              {year.isPartialFirstYear ? <span className="mini-badge">Partial first year</span> : null}
              {account?.unitAdjusted ? (
                <span className="mini-badge mini-badge--strong">Unit assumed: crores</span>
              ) : null}
              {account && account.supersededIds.length > 0 ? (
                <span className="mini-badge">Revised in a later filing</span>
              ) : null}
              {!year.hasAccounts && !year.isHorizon ? (
                <span className="mini-badge mini-badge--quiet">No accounts</span>
              ) : null}
              {year.isHorizon ? <span className="mini-badge mini-badge--quiet">Nothing filed yet</span> : null}
            </div>
          </div>
          {account ? (
            <span className="year-filing-id">
              Accounts <strong>{account.filingId}</strong>
            </span>
          ) : (
            <span className="year-filing-id year-filing-id--quiet">No accounts filing</span>
          )}
        </header>

        <div className="year-body">
          <div className="year-main">
            {account ? (
              <dl className="year-metrics">
                <div className="year-metric">
                  <dt>Revenue</dt>
                  <dd className="num">{formatLakhsFromInr(account.revenueInr)}</dd>
                  <p className="year-change">{revenueChangeLine(account.revenueChange, previous)}</p>
                </div>
                <div className="year-metric">
                  <dt>Profit</dt>
                  <dd className={`num${isLoss ? ' value-loss' : ''}`}>
                    {formatLakhsFromInr(account.profitInr)}
                    {isLoss ? <span className="loss-tag">Loss</span> : null}
                  </dd>
                  <p className="year-change">{profitChangeLine(account.profitChange, previous)}</p>
                </div>
                <div className="year-metric">
                  <dt>Margin</dt>
                  <dd className="num">
                    {account.marginPct !== null ? formatPercent(account.marginPct) : '—'}
                  </dd>
                  <p className="year-change">Profit ÷ revenue</p>
                </div>
              </dl>
            ) : (
              <div className="year-empty">
                <span className="year-empty-mark" aria-hidden="true">
                  <CornerDownRight size={18} strokeWidth={1.8} />
                </span>
                <div>
                  <p className="year-empty-title">
                    {year.isHorizon
                      ? 'Nothing is filed for this year.'
                      : 'No accounts are filed for this year.'}
                  </p>
                  <p>
                    {year.isHorizon
                      ? 'This is an empty year at the end of the record, not a year with zero revenue or profit.'
                      : 'The slot stays empty in the charts. Nothing is estimated, and no growth is calculated across the gap.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="year-side">
            <ul className="year-records">
              {year.annualReturn ? (
                <li>
                  <span className="record-kind">Annual return</span>
                  <span className="record-id">{year.annualReturn.filingId}</span>
                  <span className="record-text">
                    {formatShares(year.annualReturn.shareholders)}{' '}
                    {year.annualReturn.shareholders === 1 ? 'shareholder' : 'shareholders'} on record
                  </span>
                </li>
              ) : !year.isHorizon ? (
                <li className="record-quiet">
                  <span className="record-kind">Annual return</span>
                  <span className="record-text">None in this file.</span>
                </li>
              ) : null}

              {account?.supersededIds.map((filingId) => (
                <li key={filingId} className="record-quiet">
                  <span className="record-kind">Superseded accounts</span>
                  <span className="record-id">{filingId}</span>
                  <span className="record-text">Earlier filing for this year; not used in the figures.</span>
                </li>
              ))}

              {year.events.map((event) => (
                <li key={event.filingId} className={event.flagged ? 'record-flagged' : undefined}>
                  <span className="record-kind">{event.form}</span>
                  <span className="record-id">{event.filingId}</span>
                  <span className="record-text">
                    {event.description} Filed {formatDate(event.filed)}.
                    {event.flagged ? (
                      <span className="record-flag">Order flagged: repayment filed before its matching registration.</span>
                    ) : null}
                  </span>
                </li>
              ))}

              {!hasOtherRecords && !year.isHorizon ? (
                <li className="record-quiet">
                  <span className="record-text">No other filings fall in this financial year.</span>
                </li>
              ) : null}
            </ul>

            {year.note && account ? (
              <p className="year-note">
                <Info size={15} strokeWidth={2.2} aria-hidden="true" />
                <span>{year.note}</span>
              </p>
            ) : null}
          </div>
        </div>
      </article>
    </li>
  );
}

export function Timeline({ story, highlight }: TimelineProps) {
  const {
    ref: timelineRef,
    inView,
    reducedMotion,
  } = useInView<HTMLOListElement>('0px 0px -10% 0px', 0.02);
  // Remembers which highlight has already run out, without an extra render.
  const [clearedTick, setClearedTick] = useState<number | null>(null);
  const activeHighlight =
    highlight && highlight.tick !== clearedTick && highlight.year !== null ? highlight : null;

  useEffect(() => {
    if (!highlight) return;
    const element = document.getElementById(`year-${highlight.year}`);
    if (!element) return;

    const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';
    element.scrollIntoView({ behavior, block: 'center' });
    element.focus({ preventScroll: true });

    // The check that was just tapped opens above the timeline and shifts the
    // page for about 340ms, so scroll once more when that has settled.
    const settleTimer = window.setTimeout(() => {
      if (document.body.contains(element)) {
        element.scrollIntoView({ behavior, block: 'center' });
      }
    }, 360);

    const flashTimer = window.setTimeout(() => setClearedTick(highlight.tick), 2800);
    return () => {
      window.clearTimeout(settleTimer);
      window.clearTimeout(flashTimer);
    };
  }, [highlight, reducedMotion]);

  return (
    <section id="timeline" className="section timeline-section" aria-labelledby="timeline-heading">
      <div className="shell">
        <SectionHeader
          number="04"
          eyebrow="The years, filing by filing"
          headingId="timeline-heading"
          title="Every year on one line, and what was filed in it."
          lede="Each card groups the filings that belong to a financial year. Accounts, annual returns, board changes and loan events keep their filing IDs. Open a check above to jump straight to its year."
        />

        <ol
          ref={timelineRef}
          className={`timeline${inView ? ' is-visible' : ''}`}
          aria-label="Financial years from earliest to latest"
        >
          {story.timeline.map((year, index) => (
            <YearCard
              key={year.financialYear}
              year={year}
              previous={index > 0 ? story.timeline[index - 1] : null}
              isFlash={activeHighlight?.year === year.financialYear}
            />
          ))}
        </ol>
      </div>
    </section>
  );
}
