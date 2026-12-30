import { useState } from 'react';
import {
  ChevronDown,
  CircleAlert,
  CornerDownRight,
  Info,
  TriangleAlert,
} from 'lucide-react';
import { formatFyLabel, formatFyShort } from '../lib/format';
import type { CheckItem, Severity } from '../types/filing';
import { SectionHeader } from './SectionHeader';

interface ChecksProps {
  checks: CheckItem[];
  onJump: (check: CheckItem) => void;
}

function SeverityBadge({ severity }: { severity: Severity }) {
  if (severity === 'check') {
    return (
      <span className="badge badge--check">
        <TriangleAlert size={13} strokeWidth={2.4} aria-hidden="true" />
        Check
      </span>
    );
  }
  if (severity === 'note') {
    return (
      <span className="badge badge--note">
        <CircleAlert size={13} strokeWidth={2.2} aria-hidden="true" />
        Note
      </span>
    );
  }
  return (
    <span className="badge badge--info">
      <Info size={14} strokeWidth={2.2} aria-hidden="true" />
      Info
    </span>
  );
}

export function Checks({ checks, onJump }: ChecksProps) {
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(checks[0] ? [checks[0].id] : []),
  );
  const [seenChecks, setSeenChecks] = useState(checks);

  // A new file replaces the list, so open its first item and close old ones.
  if (seenChecks !== checks) {
    setSeenChecks(checks);
    setExpanded(new Set(checks[0] ? [checks[0].id] : []));
  }

  const toggle = (check: CheckItem): void => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(check.id)) next.delete(check.id);
      else next.add(check.id);
      return next;
    });
    onJump(check);
  };

  const countFor = (severity: Severity): number =>
    checks.filter((check) => check.severity === severity).length;
  const checkCount = countFor('check');
  const noteCount = countFor('note');
  const infoCount = countFor('info');

  return (
    <section id="checks" className="section checks-section" aria-labelledby="checks-heading">
      <div className="shell">
        <SectionHeader
          number="02"
          eyebrow="Things to check"
          headingId="checks-heading"
          title="What to check before you rely on the numbers."
          lede={
            checks.length === 0
              ? 'No gaps, revisions or unusual values were flagged in this file.'
              : `${checks.length} ${checks.length === 1 ? 'item' : 'items'}, with the most serious first. Tap one to read what happened, why it matters and how it was handled. It also jumps to that year on the timeline.`
          }
        />

        {checks.length > 0 ? (
          <>
            <ul className="checks-legend" aria-label="How to read the labels">
              {checkCount > 0 ? (
                <li>
                  <SeverityBadge severity="check" />
                  <span>{checkCount} to look at closely</span>
                </li>
              ) : null}
              {noteCount > 0 ? (
                <li>
                  <SeverityBadge severity="note" />
                  <span>{noteCount} for context</span>
                </li>
              ) : null}
              {infoCount > 0 ? (
                <li>
                  <SeverityBadge severity="info" />
                  <span>{infoCount} about unreadable rows</span>
                </li>
              ) : null}
            </ul>

            <div className="checks-list">
              {checks.map((check) => {
                const isOpen = expanded.has(check.id);
                const panelId = `check-panel-${check.id}`;
                return (
                  <article
                    key={check.id}
                    className={`check-item check-item--${check.severity}${isOpen ? ' is-open' : ''}`}
                  >
                    <h3 className="check-heading">
                      <button
                        type="button"
                        className="check-trigger"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => toggle(check)}
                      >
                        <SeverityBadge severity={check.severity} />
                        <span className="check-title">{check.title}</span>
                        <span className="check-side">
                          {check.targetYear ? (
                            <span className="check-year">{formatFyShort(check.targetYear)}</span>
                          ) : null}
                          <ChevronDown
                            className="check-chevron"
                            size={18}
                            strokeWidth={2.2}
                            aria-hidden="true"
                          />
                        </span>
                      </button>
                    </h3>

                    <div
                      id={panelId}
                      className={`check-detail-wrap${isOpen ? ' is-open' : ''}`}
                      inert={!isOpen ? true : undefined}
                    >
                      <div className="check-detail-clip">
                        <div className="check-detail">
                          <dl className="check-detail-grid">
                            <div>
                              <dt>What</dt>
                              <dd>{check.what}</dd>
                            </div>
                            <div>
                              <dt>Why it matters</dt>
                              <dd>{check.why}</dd>
                            </div>
                            <div>
                              <dt>How it was handled</dt>
                              <dd>{check.handled}</dd>
                            </div>
                          </dl>
                          {check.targetYear ? (
                            <button
                              type="button"
                              className="check-jump"
                              onClick={() => onJump(check)}
                            >
                              <span>Show {formatFyLabel(check.targetYear)} on the timeline</span>
                              <CornerDownRight size={15} strokeWidth={2.2} aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <div className="checks-empty">
            <Info size={18} strokeWidth={2} aria-hidden="true" />
            <p>Nothing in this file triggered a check. The charts and timeline still show every filed value.</p>
          </div>
        )}
      </div>
    </section>
  );
}
