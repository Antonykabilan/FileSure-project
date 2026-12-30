import { useCallback, useState } from 'react';
import { ArrowUp, CircleAlert, Info, RotateCcw, Upload } from 'lucide-react';
import { Checks } from './components/Checks';
import { FilingsList } from './components/FilingsList';
import { FinancialChart } from './components/FinancialChart';
import { Headline } from './components/Headline';
import { KpiCards } from './components/KpiCards';
import { LoadPanel } from './components/LoadPanel';
import { People } from './components/People';
import { SiteHeader } from './components/SiteHeader';
import { Timeline } from './components/Timeline';
import { APP_NAME } from './constants';
import { useCompanyStory } from './hooks/useCompanyStory';
import type { CheckItem, StoryBuildResult } from './types/filing';
import type { TimelineHighlight } from './types/ui';

function NoticeStrip({ messages }: { messages: string[] }) {
  return (
    <div className="notice-wrap">
      <div className="shell">
        <div className="notice-strip" role="status">
          <Info size={18} strokeWidth={2.2} aria-hidden="true" />
          <div>
            {messages.map((message, index) => (
              <p key={index}>{message}</p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  message: string;
  details: string[];
  onOpen: () => void;
  onReset: () => void;
}

function EmptyState({ title, message, details, onOpen, onReset }: EmptyStateProps) {
  return (
    <div className="empty-state" role="alert">
      <span className="empty-icon" aria-hidden="true">
        <CircleAlert size={26} strokeWidth={2} />
      </span>
      <h1 className="empty-title">{title}</h1>
      <p className="empty-message">{message}</p>
      {details.length > 0 ? (
        <ul className="empty-details">
          {details.map((detail, index) => (
            <li key={index}>{detail}</li>
          ))}
        </ul>
      ) : null}
      <div className="empty-actions">
        <button type="button" className="btn btn-primary" onClick={onOpen}>
          <Upload size={16} strokeWidth={2.2} aria-hidden="true" />
          <span>Load a filings JSON</span>
        </button>
        <button type="button" className="btn btn-outline" onClick={onReset}>
          <RotateCcw size={16} strokeWidth={2.1} aria-hidden="true" />
          <span>Reset to sample</span>
        </button>
      </div>
    </div>
  );
}

function SiteFooter({ onOpen }: { onOpen: () => void }) {
  return (
    <footer className="site-footer">
      <div className="shell footer-inner">
        <div className="footer-brand-block">
          <p className="footer-brand">{APP_NAME}</p>
          <p className="footer-copy">
            One company’s filings, turned into a minute. No forecasts and no invented causes.
          </p>
        </div>
        <div className="footer-actions">
          <button type="button" className="btn btn-outline btn-small" onClick={onOpen}>
            <Upload size={15} strokeWidth={2.2} aria-hidden="true" />
            <span>Load filings</span>
          </button>
          <a className="footer-top" href="#top">
            <span>Back to top</span>
            <ArrowUp size={15} strokeWidth={2.2} aria-hidden="true" />
          </a>
        </div>
      </div>
      <div className="shell footer-fine">
        <p>
          Built as a static page. Files are read in this browser only. Figures come from the loaded
          JSON; an asterisk (*) marks growth that depends on an assumed unit, and a “Loss” label
          marks a year below zero.
        </p>
      </div>
    </footer>
  );
}

export default function App() {
  const { story, error, isSample, sourceLabel, applyText, reset } = useCompanyStory();
  const [panelOpen, setPanelOpen] = useState(false);
  const [highlight, setHighlight] = useState<TimelineHighlight | null>(null);

  const openPanel = useCallback(() => setPanelOpen(true), []);
  const closePanel = useCallback(() => setPanelOpen(false), []);

  const handleLoad = useCallback(
    (text: string, label?: string): StoryBuildResult => {
      const result = applyText(text, label);
      if (result.ok) setHighlight(null);
      return result;
    },
    [applyText],
  );

  const handleReset = useCallback(() => {
    reset();
    setHighlight(null);
  }, [reset]);

  const handleJump = useCallback((check: CheckItem) => {
    if (!check.targetYear) return;
    const year = check.targetYear;
    setHighlight((previous) => ({ year, tick: (previous?.tick ?? 0) + 1 }));
  }, []);

  return (
    <div className="app" id="top">
      <a className="skip-link" href="#story">
        Skip to the story
      </a>
      <SiteHeader sourceLabel={sourceLabel} hasStory={Boolean(story)} onOpen={openPanel} />

      {story ? (
        <>
          <main id="story">
            {story.notices.length > 0 ? (
              <NoticeStrip messages={story.notices.map((notice) => notice.message)} />
            ) : null}
            <Headline story={story} sourceLabel={sourceLabel} onOpen={openPanel} />
            <KpiCards story={story} />
            <Checks checks={story.checks} onJump={handleJump} />
            <FinancialChart story={story} />
            <Timeline story={story} highlight={highlight} />
            <People story={story} />
            <FilingsList story={story} />
          </main>
          <SiteFooter onOpen={openPanel} />
        </>
      ) : (
        <>
          <main id="story" className="shell">
            <EmptyState
              title={error?.title ?? 'No story to show yet'}
              message={error?.message ?? 'Load a filings JSON file, or return to the sample.'}
              details={error?.details ?? []}
              onOpen={openPanel}
              onReset={handleReset}
            />
          </main>
          <SiteFooter onOpen={openPanel} />
        </>
      )}

      <LoadPanel
        open={panelOpen}
        isSample={isSample}
        onClose={closePanel}
        onLoad={handleLoad}
        onReset={handleReset}
      />
    </div>
  );
}
