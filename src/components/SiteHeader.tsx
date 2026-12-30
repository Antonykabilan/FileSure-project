import { Upload } from 'lucide-react';
import { APP_NAME } from '../constants';

interface SiteHeaderProps {
  sourceLabel: string;
  hasStory: boolean;
  onOpen: () => void;
}

export function SiteHeader({ sourceLabel, hasStory, onOpen }: SiteHeaderProps) {
  return (
    <header className="site-header">
      <div className="shell header-inner">
        <a className="brand" href="#top" aria-label={`${APP_NAME}, back to top`}>
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="brand-copy">
            <span className="brand-name">{APP_NAME}</span>
            <span className="brand-tag">Filings, read in a minute</span>
          </span>
        </a>

        <div className="header-actions">
          {hasStory ? (
            <span className="source-chip" title={`Source: ${sourceLabel}`}>
              <span className="source-dot" aria-hidden="true" />
              <span className="source-chip-label">Source</span>
              <span className="source-chip-value">{sourceLabel}</span>
            </span>
          ) : null}
          <button type="button" className="btn btn-primary btn-small" onClick={onOpen}>
            <Upload size={16} strokeWidth={2.2} aria-hidden="true" />
            <span>Load filings</span>
          </button>
        </div>
      </div>
    </header>
  );
}
