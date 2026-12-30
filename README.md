# FileSure

FileSure turns one company's filing JSON into a one-minute story for a chartered accountant, a lawyer or a business owner. Open the page and you get the headline, four figures, what to check before relying on the numbers, year-by-year charts, a timeline that keeps every filing ID, who runs and owns the company, and every filing with its raw values one tap away.

It is a single static page built with React, TypeScript, Vite, Recharts and Lucide, with hand-written CSS (Tailwind is installed in the project but no Tailwind classes are used; all styling lives in `src/index.css`). Everything runs in the browser. No file is uploaded, stored or sent anywhere.

The sample company, Tarangini Packaging Private Limited, and every figure in `src/data/filings.json` are made up.

## Run it

You need Node.js 20 or newer (developed on Node 24).

```bash
npm install
npm run dev        # local dev server, http://localhost:5173
npm test           # 32 Vitest tests: engine + rendered app
npm run lint       # oxlint
npm run build      # type-check and build to dist/
npm run preview    # serve the production build locally
```

`dist/` is a plain static folder and can be uploaded to any static host, including Vercel, with no environment variables or server code. `index.html` loads the Bricolage Grotesque font from Google Fonts; without a network connection the page falls back to the system sans-serif and stays fully readable.

## Using the page

- **Load filings** (header, footer, or the load panel) accepts a pasted JSON document or a `.json` file up to 2 MB, by choosing or dropping it. **Reset to sample** brings Tarangini back.
- A file that cannot be read at all (empty, invalid JSON, wrong shape, no accounts) shows a plain explanation inside the panel and leaves the story already on screen untouched.
- A file with some usable rows renders the usable rows and shows a notice plus an Info check listing the skipped rows.
- **Things to check**: each item says what happened, why it matters and how it was handled. Opening an item with a year jumps to that year on the timeline and highlights it.
- **All filings**: open any row to see the values exactly as filed (raw date, raw unit, raw amounts, and any superseded entry).

## Input shape

```jsonc
{
  "company": "Company name",
  "note": "Optional; shown on the headline panel",
  "filings": [
    // Form is one of: Incorporation, Accounts, Annual return, Share allotment,
    // Loan registered, Loan repaid, Director joined, Director left
    {
      "id": "S1234",
      "form": "Accounts",
      "filed": "2025-10-30",          // YYYY-MM-DD or DD/MM/YYYY
      "financial_year": "2024-25",    // required for Accounts and Annual return
      "unit": "lakhs",                // rupees | lakhs | crores, Accounts only
      "revenue": 1124.6,
      "profit": 102.3,
      "note": "Optional"              // Accounts only
    }
    // Other forms use the fields shown in the sample file:
    // Incorporation: directors[], capital_inr
    // Annual return: shareholders
    // Share allotment: shares, raised_inr
    // Loan registered / Loan repaid: lender, amount_inr
    // Director joined / Director left: name
  ]
}
```

The sample file is `src/data/filings.json`, copied byte-for-byte from the supplied `filings.json` (SHA-256 `BA2E47F2F4185975D3F34483F1397BAF8E0A6DB06C57D84D1BADDD862DADFF1C`). No value in it was edited or invented.

## Data flow

One direction only. Engine functions are pure TypeScript with no React and no DOM; components contain no business rules. Nothing in the engine refers to a filing ID or a company name.

```
JSON text
  → parse          engine/load.ts        size limit, JSON.parse, friendly errors
  → validate       engine/validate.ts    shape, known forms, per-form fields, dates, units
  → normalise      engine/normalize.ts   both date formats, units to whole rupees, FY labels, trailing rows
  → resolve        engine/resolve.ts     exact duplicates dropped; accounts revisions superseded
  → anomalies      engine/anomalies.ts   unit assumptions, gaps, missing returns, loan order, partial year, horizon
  → calculate      engine/calculate.ts   chosen values, growth, margins, CAGR, KPIs, waterfall steps
  → insights       engine/insights.ts    headline sentences, checks, people, ownership, loans, filing summaries
  → buildStory     engine/buildStory.ts  assembles the Story once; tests call this directly
  → hooks/useCompanyStory.ts             memoises the story in state; rebuilds only on load or reset
  → components                           render the story
```

`src/lib/format.ts` holds the display formatters (lakhs/crores, percentages, dates, financial-year labels); `src/lib/scale.ts` builds tidy zero-including axis scales from filed values only. `src/types/filing.ts` is the single source of types for the engine and UI.

## Rules the engine follows

- **Dates**: `YYYY-MM-DD` and `DD/MM/YYYY` are both accepted and stored as `YYYY-MM-DD`; the raw value is kept for the filing list. A different raw format on an otherwise identical duplicate row is flagged.
- **Money**: stored as whole rupees. Input units `rupees`, `lakhs` and `crores` are converted with an exact multiplier. Display is in lakh (or crore for large capital amounts), with `₹` and `tabular-nums`.
- **Duplicates**: rows identical after normalisation collapse to one; the dropped row count and IDs are shown in the filing list and a check.
- **Revisions**: for the same financial year, the latest filed Accounts row is used; earlier ones stay visible as superseded and are never added into totals.
- **Suspect units**: an Accounts year whose revenue differs from *each* filed neighbour by 20× or more, where scaling by 100 lands within 3× of both, is treated as crores. It is labelled “Unit assumed: crores”, the filed figures stay visible, and every growth figure that depends on it carries `*`.
- **Missing years**: an empty financial year between filed years stays an empty slot. Nothing is interpolated and no growth is calculated across the gap. The first full year after the gap is marked “not calculated”.
- **Profit changes**: a percentage is shown only when both years are positive. Otherwise the language is “Turned to profit”, “Turned to loss”, “Loss narrowed” or “Loss widened”.
- **Partial first year**: when incorporation falls inside the earliest financial year, that year is marked partial; growth from it is labelled, and the yearly growth figure starts at the first full year.
- **Empty horizon**: if the latest filed date belongs to a financial year with no accounts (FY2025-26 in the sample), that year appears as an empty slot marked “nothing filed yet”, not as a missing annual return.
- **Annual returns**: missing years are flagged; no shareholder count is inferred for them.
- **Loans**: a repayment filed before its matching registration is flagged and never described as closed or outstanding. Loan rows are shown as events, not a status.
- **Checks** have three severities and always print the word: **Check** (solid plum badge, alert icon), **Note** (outlined badge), **Info** (plain text, info icon).
- **No invented causes**: the story reports what filings say and what the arithmetic shows, nothing more.

### Sample results (for regression)

19 rows → 18 unique filings. Revenue in ₹ lakh: FY17 18.4 (partial), FY18 96.4, FY19 214.7, FY20 198.3, FY21 missing, FY22 412.9 (S1171 supersedes S1166), FY23 638, FY24 891 (assumed crores; filed 8.91), FY25 1,124.6. Profit: −3.1, 4.1, 18.2, −22.6, missing, 29.8, 54, 77, 102.3. Latest margin 9.1%. Yearly revenue growth 42.0% (FY2017-18 → FY2024-25, seven years, spanning the missing year and depending on the assumed unit). 11 checks: 4 Check, 7 Note.

## Design notes

- **One hue, plum only**: `#2A1038`, `#6B2C8A`, `#9A63B5`, muted `#6E5F76`, `#F1EAF4`, surface `#FAF8FB`, white. Every chart, badge, hatch and state uses these.
- **Brand**: the page, footer, browser title and all favicon sizes use the FileSure name and the same three-bar plum mark as the header logo. The favicons use new filenames rather than the old `/favicon.svg` path so browsers do not keep a cached icon after deploying.
- **Golden-ratio gradient** `linear-gradient(135deg, #2A1038 0%, #6B2C8A 61.8%, #9A63B5 100%)` appears only on the headline panel and the revenue columns. A dark wash sits behind the bottom-right of the headline so small white text never rests on the lightest stop.
- **Layout**: 61.8 / 38.2 columns for the hero, the KPI lead pair, the chart column and its aside, and the people panels. Spacing steps 8 / 13 / 21 / 34 / 55 px; type scale ratio 1.272; Bricolage Grotesque with optical sizing on headings and system fallback; figures use `tabular-nums`.
- **Charts**: aligned revenue and profit column charts with separate vertical scales (each includes zero). Revenue columns use the gradient; profit columns are solid plum. The assumed-unit year is hatched, losses fall below zero hatched and labelled “Loss”, the missing year has an empty pale slot, and the horizon year is empty. Hovering or tapping a column shows a tooltip; the “Values behind the charts” table carries the same numbers in text. Optional extras: sparklines on the revenue and profit cards, a profit-margin line with gaps left unconnected, and a revenue waterfall in which the gap and the assumed year are shown as single labelled steps.
- **Motion**: 200–600 ms ease-out only. Columns grow once when seen, the timeline rail draws on scroll, details expand on tap. `prefers-reduced-motion` turns animation and smooth scrolling off, and all content is present in the DOM if no animation ever runs.
- **Phone (checked at 360 px)**: single column, no sideways scroll, 44 px tap targets, filings shown as a list, the value table stacked into labelled rows.
- **Accessibility**: landmarks and one `h1`, heading order, skip link, labels on every control, `aria-expanded` / `aria-controls` accordions with `inert` when closed, visible focus rings, `role="img"` summaries on chart frames, an sr-only caption on the value table, and an alert role on errors.

## Decisions taken where the brief left room

- **Partial uploads**: usable rows render with a notice; a file with zero usable rows or accounts shows an error and keeps the previous story.
- **Growth wording**: 42.0% is shown as “42.0% a year”, with both caveats printed beside it.
- **Capital**: shown as “capital at incorporation”.
- **Timeline range**: derived generically from the financial years of all filings (earliest year to the year after the latest filed date when that year has no filings).
- **Horizon year**: the empty year after the latest filing is treated as “nothing filed yet”, not as a missing annual return.
- **Sample identity**: pasting the sample file again is labelled “Sample file”, the same as the built-in sample.
- **Repeated check taps**: opening or closing a check with a year always jumps to that year.
- **Top-level note**: `note` is optional; a default fictional-data note is used when it is absent.
- **Tailwind**: present in `package.json` and the Vite plugins, unused by the CSS.

## Known limits and problems

- **Fonts** come from Google Fonts. Offline, or where Google Fonts is blocked, the system sans-serif is used. The page was tested with the font loaded, not offline.
- **Bundle size**: the production build is about 783 kB of JavaScript (224 kB gzipped), mostly Recharts. Vite prints a chunk-size warning. It is a single page and loads fine locally, but it has not been code-split.
- **Tailwind plugin** is wired into `vite.config.ts` but nothing uses Tailwind utilities. It could be removed without changing the page.
- **JS engine scope**: only the eight known form names are understood. Unknown forms and unreadable rows are skipped with an Info check. Whole-rupee storage assumes revenue, profit, capital, loan and allotment amounts are integers; fractional rupees in the input are rounded.
- **Date ambiguity**: dates must be `YYYY-MM-DD` or `DD/MM/YYYY`; anything else fails validation for that row.
- **Unit rule** is a heuristic fixed to the brief’s thresholds (20× against both neighbours, ×100 within 3×). Unusual real data can defeat it; when it misfires the assumption is at least labelled and reversible by editing the JSON.
- **Browser support**: uses native `<dialog>`, `inert`, CSS container queries and `:has`-free selectors, so it targets current evergreen browsers. Older browsers may show the load panel inline rather than modal, or wrap table labels differently.
- **File reading** is limited to 2 MB by design; larger files are rejected with an explanation rather than parsed slowly.
- **Ownership** is shown only for years with an annual return; loan rows are events and the page deliberately makes no claim about what is still outstanding.
- **No persistence**: reloading returns to the sample; nothing is saved between visits.
- **No deployment was performed**. No `vercel` or GitHub CLI is installed here and the folder is not a git repository; the built `dist/` is ready for the user to deploy through Antigravity.

## What was checked, and what was not

Checked:

- `npm test`: 32 tests pass (26 engine, 6 rendered-app tests covering branding and favicon links, the sample story, check-to-year jump and highlight, raw-value expansion, invalid / wrong-shape / empty / no-accounts inputs, a partial upload and reset).
- `npx tsc -b`, `npm run lint` (0 warnings) and `npm run build`.
- Headless Chrome at 1366 × 900 and 360 × 780 against the dev server: no sideways overflow at either width, all sections inspected visually, the ₹ glyph and Bricolage Grotesque loaded, no console errors or warnings.
- A scripted interaction pass in the same browser: load panel open, invalid JSON, wrong shape, partial upload, check tap → timeline highlight in view, raw values expand, reset to sample.
- Sample JSON checksum compared with the supplied file.

Not checked:

- Real phones, Safari, Firefox or Edge.
- A screen-reader pass (VoiceOver, NVDA, TalkBack).
- Offline font fallback appearance and very slow connections.
- Displaying a multi-hundred-filing upload in the browser (it is covered by an engine test only).
- The 2 MB rejection path in a real browser (engine-tested only).
- Colour contrast measured with an automated tool; contrast was judged by eye against the rendered screenshots.
- Vercel deployment.

The production `dist/` build was also served with `npm run preview` and loaded in headless Chrome at 1366 × 900 and 360 × 780: no sideways overflow, no console errors, font loaded. After the rename, the preview served the FileSure title, header and footer, and `/filesure-mark.svg`, `/favicon.ico`, `/favicon-32.png` and `/apple-touch-icon.png` all returned 200 with the correct image content types.

## Project layout

```
index.html               title, font links, favicon links
public/filesure-mark.svg plum bar-mark favicon (same shape as the header logo)
public/favicon.ico       multi-size icon fallback (16, 32, 48, 64)
public/favicon-32.png    32px PNG icon fallback
public/apple-touch-icon.png  180px touch icon
src/
  App.tsx                page order, notices, empty state, highlight state, load panel
  constants.ts           plum tokens, gradient, unit multipliers, limits
  index.css              all styling, tokens, responsive and motion rules
  data/filings.json      sample data (unchanged)
  engine/                pure pipeline described above
  hooks/                 useCompanyStory (memoised story), useInView (one-shot reveal)
  lib/                   formatters and axis scale helper
  types/                 Story and UI types
  components/            Headline, KpiCards, Checks, FinancialChart, MarginChart,
                         WaterfallChart, Timeline, People, FilingsList, LoadPanel,
                         SiteHeader, SectionHeader, Sparkline
tests/
  engine.test.ts         engine and sample-figure regression tests
  app.test.tsx           rendered page and interaction tests
  setup.ts               Testing Library cleanup and jsdom stubs
```
