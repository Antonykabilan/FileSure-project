import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { formatDate, formatFyLabel } from '../lib/format';
import type { Story } from '../types/filing';
import { SectionHeader } from './SectionHeader';

interface FilingsListProps {
  story: Story;
}

export function FilingsList({ story }: FilingsListProps) {
  const [openRows, setOpenRows] = useState<Set<number>>(() => new Set());
  const [seenFilings, setSeenFilings] = useState(story.filings);

  // A new file brings a new list; close any raw-value panels from the old one.
  if (seenFilings !== story.filings) {
    setSeenFilings(story.filings);
    setOpenRows(new Set());
  }

  const toggleRow = (index: number): void => {
    setOpenRows((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const uniqueCount = story.meta.uniqueFilingCount;
  const rawCount = story.meta.rawRowCount;
  const lede =
    rawCount === uniqueCount
      ? `${uniqueCount} ${uniqueCount === 1 ? 'row is' : 'rows are'} one unique filing, newest first. Open any row for the values as filed, including raw dates, units and any superseded entry.`
      : `${rawCount} filed rows resolve to ${uniqueCount} unique filings, newest first. Open any row for the values as filed, including raw dates, units and any superseded entry.`;

  return (
    <section id="filings" className="section filings-section" aria-labelledby="filings-heading">
      <div className="shell">
        <SectionHeader
          number="06"
          eyebrow="Every filing"
          headingId="filings-heading"
          title={`All ${uniqueCount} ${uniqueCount === 1 ? 'filing' : 'filings'}, with raw values one tap away.`}
          lede={lede}
        />

        <div className="filings-card">
          <div className="filings-head" aria-hidden="true">
            <span>Form &amp; filing ID</span>
            <span>Filed</span>
            <span>Financial year</span>
            <span>What it says</span>
            <span>Status</span>
            <span className="filings-head-toggle">Raw</span>
          </div>

          <ul className="filings-list" aria-label="All unique filings, newest first">
            {story.filings.map((row, index) => {
              const isOpen = openRows.has(index);
              const panelId = `filing-raw-${index}`;
              const dateShowsRaw = row.filedRaw !== row.filed;
              return (
                <li
                  key={`${row.filingId}-${row.form}-${index}`}
                  className={`filing-row${isOpen ? ' is-open' : ''}${row.status === 'Superseded' ? ' is-superseded' : ''}`}
                >
                  <button
                    type="button"
                    className="filing-summary"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    aria-label={`${row.form} ${row.filingId}, filed ${formatDate(row.filed)}. ${isOpen ? 'Hide' : 'Show'} raw values`}
                    onClick={() => toggleRow(index)}
                  >
                    <span className="filing-cell filing-form">
                      <span className="filing-form-name">{row.form}</span>
                      <span className="record-id">{row.filingId}</span>
                    </span>
                    <span className="filing-cell filing-date">
                      <span className="filing-value num">{formatDate(row.filed)}</span>
                      {dateShowsRaw ? (
                        <span className="filing-sub">Filed as {row.filedRaw}</span>
                      ) : null}
                    </span>
                    <span className="filing-cell filing-fy">
                      <span className="filing-value num">
                        {row.financialYear ? formatFyLabel(row.financialYear) : '—'}
                      </span>
                      {!row.financialYear ? <span className="filing-sub">Not year-specific</span> : null}
                    </span>
                    <span className="filing-cell filing-what">{row.summary}</span>
                    <span className="filing-cell filing-status">
                      <span
                        className={`status-pill status-pill--${row.status === 'Current' ? 'current' : 'superseded'}`}
                      >
                        {row.status}
                      </span>
                      {row.supersededBy ? (
                        <span className="filing-sub">by {row.supersededBy}</span>
                      ) : null}
                    </span>
                    <span className="filing-cell filing-toggle">
                      <span>{isOpen ? 'Hide raw' : 'Raw values'}</span>
                      <ChevronDown
                        className="filing-chevron"
                        size={17}
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    </span>
                  </button>

                  <div
                    id={panelId}
                    className={`filing-raw-wrap${isOpen ? ' is-open' : ''}`}
                    inert={!isOpen ? true : undefined}
                  >
                    <div className="filing-raw-clip">
                      <div className="filing-raw">
                        <p className="filing-raw-title">Values as filed</p>
                        <dl className="raw-grid">
                          {row.rawFields.map((field) => (
                            <div key={field.label} className="raw-field">
                              <dt>{field.label}</dt>
                              <dd>{field.value}</dd>
                            </div>
                          ))}
                        </dl>
                        {row.status === 'Superseded' && row.supersededBy ? (
                          <p className="filing-raw-note">
                            Superseded by {row.supersededBy}. Kept for reference; not used in any
                            chart or total on this page.
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
