# FileSure — Project Overview

**FileSure** turns a company's filing JSON into a clear, one-minute financial and governance story for chartered accountants, lawyers, and business owners. Everything runs locally in the browser—no files are uploaded to a server, stored remotely, or sent anywhere.

## Key Capabilities

- **Instant Executive Headline & 4 KPIs**: Latest revenue, latest profit & margin, compound yearly revenue growth (CAGR), and current director count.
- **Automated Verification Checks**: Flags partial first years, losses, missing annual returns, large revenue swings, unit assumptions (e.g., crores vs. lakhs), duplicate rows, and out-of-order loan repayments with `Check`, `Note`, and `Info` badges.
- **Interactive Charts & Data Tables**: Aligned revenue and profit column charts (with loss hatching, missing-year slots, and assumed-unit markers), profit-margin trend, revenue waterfall, and an accessible *Values behind the charts* table.
- **Chronological Timeline & People**: Year-by-year filing timeline with check-to-year jump highlighting, board composition (current & former directors), shareholder counts, incorporation capital, share allotments, and loan events.
- **Raw Filing Inspector & Custom JSON Upload**: Load any `.json` file (up to 2 MB) via file picker, drag-and-drop, or paste, and inspect raw filed values per row.

## Architecture & Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Recharts 3, Lucide React
- **Pure Data Pipeline** (`src/engine/`):
  `load` → `validate` → `normalize` → `resolve` → `anomalies` → `calculate` → `insights` → `buildStory`
- **Testing**: Vitest + React Testing Library (`tests/engine.test.ts` and `tests/app.test.tsx`)

## Links

- **GitHub Repository**: https://github.com/Antonykabilan/FileSure-project (Public)
- **Vercel Live URL**: https://filesure-project-ten.vercel.app
- **Vercel Project Dashboard**: https://vercel.com/antonykabilans-projects/filesure-project
