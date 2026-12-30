interface SectionHeaderProps {
  number: string;
  eyebrow: string;
  title: string;
  headingId: string;
  lede?: string;
}

/** Numbered editorial heading used by every major section. */
export function SectionHeader({ number, eyebrow, title, headingId, lede }: SectionHeaderProps) {
  return (
    <header className="section-head">
      <div className="section-head-main">
        <p className="eyebrow">
          <span className="eyebrow-num" aria-hidden="true">
            {number}
          </span>
          {eyebrow}
        </p>
        <h2 id={headingId} className="section-title">
          {title}
        </h2>
      </div>
      {lede ? <p className="section-lede">{lede}</p> : null}
    </header>
  );
}
