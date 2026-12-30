import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { formatFyLabel } from '../lib/format';
import type { Story } from '../types/filing';

interface HeadlineProps {
  story: Story;
  sourceLabel: string;
  onOpen: () => void;
}

/**
 * The headline panel carries the page's golden-ratio gradient. Small text is
 * kept on the dark side or on a dark wash; the lightest stop is decoration only.
 */
export function Headline({ story, sourceLabel, onOpen }: HeadlineProps) {
  const [firstSentence, ...rest] = story.headline;
  const firstYear = story.figures[0]?.financialYear;
  const lastYear = story.figures[story.figures.length - 1]?.financialYear;

  return (
    <section className="hero" aria-labelledby="story-title">
      <div className="shell hero-grid">
        <div className="hero-panel">
          <div className="hero-orbit hero-orbit--one" aria-hidden="true" />
          <div className="hero-orbit hero-orbit--two" aria-hidden="true" />
          <div className="hero-orbit hero-orbit--three" aria-hidden="true" />

          <p className="hero-eyebrow">
            <span className="hero-eyebrow-mark" aria-hidden="true" />
            The one-minute story
          </p>
          <h1 id="story-title" className="hero-title">
            {firstSentence ?? `${story.company}: the filings, in one minute.`}
          </h1>
          {rest.map((sentence, index) => (
            <p key={index} className="hero-lead">
              {sentence}
            </p>
          ))}

          <p className="hero-note">
            <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
            <span>{story.note}</span>
          </p>
        </div>

        <aside className="hero-aside" aria-label="How to read this story">
          <p className="eyebrow eyebrow--tight">Read it in three passes</p>
          <ol className="how-list">
            <li>
              <span className="how-num" aria-hidden="true">
                01
              </span>
              <div>
                <strong>Start with the four figures.</strong>
                <p>Revenue, profit, yearly growth and the board, as the latest accounts show them.</p>
              </div>
            </li>
            <li>
              <span className="how-num" aria-hidden="true">
                02
              </span>
              <div>
                <strong>Scan what needs checking.</strong>
                <p>Each item says what happened, why it matters and how it was handled.</p>
              </div>
            </li>
            <li>
              <span className="how-num" aria-hidden="true">
                03
              </span>
              <div>
                <strong>Trace any year back.</strong>
                <p>Charts, timeline and filing list keep the source ID beside every figure.</p>
              </div>
            </li>
          </ol>

          <dl className="hero-meta">
            <div>
              <dt>Filing window</dt>
              <dd>
                {firstYear && lastYear
                  ? `${formatFyLabel(firstYear)} to ${formatFyLabel(lastYear)}`
                  : 'No financial years'}
              </dd>
            </div>
            <div>
              <dt>On file</dt>
              <dd>
                {story.meta.accountsCount} of {story.meta.financialYearCount} years have accounts ·{' '}
                {story.meta.uniqueFilingCount} unique filings
              </dd>
            </div>
            <div>
              <dt>Source</dt>
              <dd className="hero-meta-source">{sourceLabel}</dd>
            </div>
          </dl>

          <button type="button" className="btn btn-outline btn-block" onClick={onOpen}>
            <span>Load another file</span>
            <ArrowUpRight size={16} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </aside>
      </div>
    </section>
  );
}
