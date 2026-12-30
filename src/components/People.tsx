import { TriangleAlert } from 'lucide-react';
import {
  formatCroresFromInr,
  formatDate,
  formatFyLabel,
  formatRupees,
  formatShares,
} from '../lib/format';
import type { Story } from '../types/filing';
import { SectionHeader } from './SectionHeader';

interface PeopleProps {
  story: Story;
}

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function loanAmount(amountInr: number): string {
  return amountInr >= 10_000_000 ? formatCroresFromInr(amountInr) : formatRupees(amountInr);
}

export function People({ story }: PeopleProps) {
  const { directors, ownership, allotments, capital, loan } = story.people;

  return (
    <section id="people" className="section people-section" aria-labelledby="people-heading">
      <div className="shell">
        <SectionHeader
          number="05"
          eyebrow="People, ownership & loans"
          headingId="people-heading"
          title="Who runs it, who owns it, and what was borrowed."
          lede="The file gives names, dates and counts, not a full cap table. Ownership is shown only for years with an annual return, and loan filings are shown as events, not as a status."
        />

        <div className="people-grid people-grid--top">
          <article className="panel board-panel" aria-labelledby="board-title">
            <header className="panel-head">
              <div>
                <p className="panel-kicker">The board</p>
                <h3 id="board-title" className="panel-title">
                  Directors after the latest filing
                </h3>
              </div>
              <span className="panel-count num">
                {directors.current.length} {directors.current.length === 1 ? 'director' : 'directors'}
              </span>
            </header>

            {directors.current.length > 0 ? (
              <ul className="director-grid">
                {directors.current.map((name) => (
                  <li key={name} className="director">
                    <span className="director-avatar" aria-hidden="true">
                      {initialsOf(name)}
                    </span>
                    <div className="director-copy">
                      <p className="director-name">{name}</p>
                      <p className="director-role">On the board after the latest director filing</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="panel-empty">
                No current director is shown in the director filings. This file may not include every
                board change.
              </p>
            )}

            {directors.former.length > 0 ? (
              <div className="panel-block">
                <h4 className="panel-subtitle">Former directors on file</h4>
                <ul className="former-list">
                  {directors.former.map((person) => (
                    <li key={person.name}>
                      <span className="former-name">{person.name}</span>
                      <span className="former-meta">
                        Left {formatDate(person.date)} · <span className="record-id">{person.filingId}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {directors.events.length > 0 ? (
              <div className="panel-block">
                <h4 className="panel-subtitle">Board changes, filing by filing</h4>
                <ol className="event-list">
                  {directors.events.map((event, index) => (
                    <li key={`${event.filingId}-${index}`}>
                      <span className="event-marker" aria-hidden="true" />
                      <span className="event-date">{formatDate(event.filed)}</span>
                      <span className="record-id">{event.filingId}</span>
                      <span className="event-text">{event.description}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}

            <p className="panel-note">{directors.basis}</p>
          </article>

          <article className="panel ownership-panel" aria-labelledby="ownership-title">
            <header className="panel-head">
              <div>
                <p className="panel-kicker">Ownership</p>
                <h3 id="ownership-title" className="panel-title">
                  Shareholders on record
                </h3>
              </div>
            </header>

            {ownership.returns.length > 0 ? (
              <ul className="ownership-list">
                {ownership.returns.map((item) => (
                  <li key={item.financialYear}>
                    <div className="ownership-year">
                      <span className="ownership-fy">{formatFyLabel(item.financialYear)}</span>
                      <span className="ownership-id">
                        Annual return <span className="record-id">{item.filingId}</span>
                      </span>
                    </div>
                    <div className="ownership-count">
                      <strong className="num">{formatShares(item.shareholders)}</strong>
                      <span>{item.shareholders === 1 ? 'shareholder' : 'shareholders'}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="panel-empty">No annual returns are present, so shareholder counts are unavailable.</p>
            )}

            <p className="panel-note">{ownership.note}</p>
          </article>
        </div>

        <div className="people-grid people-grid--bottom">
          <article className="panel capital-panel" aria-labelledby="capital-title">
            <header className="panel-head">
              <div>
                <p className="panel-kicker">Capital &amp; allotment</p>
                <h3 id="capital-title" className="panel-title">
                  Capital at incorporation
                </h3>
              </div>
            </header>

            {capital ? (
              <div className="capital-figure">
                <p className="capital-value num">{formatRupees(capital.amountInr)}</p>
                <p className="capital-meta">
                  Filed with incorporation {capital.filingId} on {formatDate(capital.filed)}.
                </p>
              </div>
            ) : (
              <p className="panel-empty">No incorporation filing with a capital amount is present.</p>
            )}

            <div className="panel-block">
              <h4 className="panel-subtitle">Share allotments</h4>
              {allotments.length > 0 ? (
                <ul className="allotment-list">
                  {allotments.map((item) => (
                    <li key={item.filingId}>
                      <div className="allotment-top">
                        <span className="allotment-shares num">
                          {formatShares(item.shares)} shares
                        </span>
                        <span className="record-id">{item.filingId}</span>
                      </div>
                      <p className="allotment-amount">
                        {formatRupees(item.raisedInr)} raised · filed {formatDate(item.filed)}
                      </p>
                      {item.impliedPriceInr !== null ? (
                        <p className="allotment-implied">
                          <span className="num">{formatRupees(item.impliedPriceInr)}</span> per share,
                          implied from the amount raised ÷ shares allotted.
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="panel-empty">No share allotments appear in this file.</p>
              )}
            </div>

            <p className="panel-note">
              “Capital at incorporation” is the amount filed with incorporation. The file does not
              separate authorised capital from paid-up capital.
            </p>
          </article>

          <article className="panel loan-panel" aria-labelledby="loan-title">
            <header className="panel-head">
              <div>
                <p className="panel-kicker">Borrowing</p>
                <h3 id="loan-title" className="panel-title">
                  Loan filings
                </h3>
              </div>
              <span className="panel-count num">
                {loan.registrations.length} registered · {loan.repayments.length}{' '}
                {loan.repayments.length === 1 ? 'repayment' : 'repayments'}
              </span>
            </header>

            <div className="loan-columns">
              <div className="loan-column">
                <h4 className="panel-subtitle">Loan registered</h4>
                {loan.registrations.length > 0 ? (
                  <ul className="loan-list">
                    {loan.registrations.map((item) => (
                      <li key={item.filingId} className="loan-item">
                        <div className="loan-item-head">
                          <span className="loan-lender">{item.lender}</span>
                          <span className="record-id">{item.filingId}</span>
                        </div>
                        <p className="loan-amount num">{loanAmount(item.amountInr)}</p>
                        <p className="loan-date">
                          Filed {formatDate(item.filed)}
                          {item.hasLaterRepayment ? ' · a matching repayment appears later in the file' : ''}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="panel-empty">No loan registrations appear in this file.</p>
                )}
              </div>

              <div className="loan-column">
                <h4 className="panel-subtitle">Repayments filed</h4>
                {loan.repayments.length > 0 ? (
                  <ul className="loan-list">
                    {loan.repayments.map((item) => (
                      <li key={item.filingId} className="loan-item">
                        <div className="loan-item-head">
                          <span className="loan-lender">{item.lender}</span>
                          <span className="record-id">{item.filingId}</span>
                        </div>
                        <p className="loan-amount num">{loanAmount(item.amountInr)}</p>
                        <p className="loan-date">Filed {formatDate(item.filed)}</p>
                        {!item.hasEarlierMatchingRegistration ? (
                          <p className="loan-flag">
                            <TriangleAlert size={14} strokeWidth={2.4} aria-hidden="true" />
                            <span>Flagged: no earlier matching registration is on file.</span>
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="panel-empty">No repayment filings appear in this file.</p>
                )}
              </div>
            </div>

            <p className="panel-note">{loan.note}</p>
          </article>
        </div>
      </div>
    </section>
  );
}
