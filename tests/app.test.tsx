import { existsSync, readFileSync } from 'node:fs';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '../src/App';

const CUSTOM_PARTIAL = JSON.stringify({
  company: 'Kestrel Boxes LLP',
  note: 'Test file. Every figure here is made up.',
  filings: [
    { id: 'Z7', form: 'Annual return', filed: '2022-09-20', financial_year: '2021-22', shareholders: 2 },
    {
      id: 'Z8',
      form: 'Accounts',
      filed: '2023-10-01',
      financial_year: '2022-23',
      unit: 'lakhs',
      revenue: 50,
      profit: 2,
    },
    {
      id: 'Z9',
      form: 'Accounts',
      filed: '2024-10-01',
      financial_year: '2023-24',
      unit: 'lakhs',
      revenue: 60,
      profit: -3,
    },
    // Unknown unit: skipped, so the rest of the file still renders with a notice.
    {
      id: 'Z10',
      form: 'Accounts',
      filed: '2025-10-01',
      financial_year: '2024-25',
      unit: 'bushels',
      revenue: 70,
      profit: 4,
    },
  ],
});

const NO_ACCOUNTS = JSON.stringify({
  company: 'Only Returns LLP',
  filings: [
    { id: 'R1', form: 'Annual return', filed: '2024-09-20', financial_year: '2023-24', shareholders: 2 },
  ],
});

async function openLoadPanel(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  const buttons = screen.getAllByRole('button', { name: 'Load filings' });
  const headerButton = buttons[0];
  if (!headerButton) throw new Error('Load filings button not found');
  await user.click(headerButton);
  return screen.getByRole('dialog');
}

describe('branding', () => {
  it('uses the FileSure name and the bar-mark favicon across the page and document', () => {
    render(<App />);

    const brandLink = screen.getByRole('link', { name: 'FileSure, back to top' });
    expect(brandLink).toHaveTextContent('FileSure');
    expect(brandLink).toHaveTextContent('Filings, read in a minute');
    expect(document.querySelector('.footer-brand')).toHaveTextContent('FileSure');
    expect(screen.queryByText(/FilingStory/)).not.toBeInTheDocument();

    const html = readFileSync('index.html', 'utf8');
    expect(html).toContain('<title>FileSure — filings, read in a minute</title>');
    expect(html).toContain('content="FileSure turns');
    expect(html).toContain('href="/filesure-mark.svg"');
    expect(html).toContain('href="/favicon.ico"');
    expect(html).not.toContain('FilingStory');

    for (const file of [
      'public/filesure-mark.svg',
      'public/favicon.ico',
      'public/favicon-32.png',
      'public/apple-touch-icon.png',
    ]) {
      expect(existsSync(file), file).toBe(true);
    }
    expect(existsSync('public/favicon.svg'), 'old Vite-path favicon removed').toBe(false);
  });
});

describe('sample story', () => {
  it('renders the headline, four figures, checks, charts table and filings', () => {
    render(<App />);

    const title = screen.getByRole('heading', { level: 1 });
    expect(title).toHaveTextContent(
      'Tarangini Packaging Private Limited was incorporated on 11 Jul 2016',
    );
    expect(screen.getByText('This company and every figure are made up.')).toBeInTheDocument();

    // Four figures.
    const revenueCard = screen.getByRole('article', { name: 'Latest revenue' });
    expect(within(revenueCard).getByText('₹1,124.6 lakh')).toBeInTheDocument();
    expect(within(revenueCard).getByText('FY2024-25')).toBeInTheDocument();

    const profitCard = screen.getByRole('article', { name: 'Latest profit' });
    expect(within(profitCard).getByText('₹102.3 lakh')).toBeInTheDocument();
    expect(within(profitCard).getByText('9.1% margin')).toBeInTheDocument();

    const growthCard = screen.getByRole('article', { name: 'Yearly revenue growth' });
    expect(within(growthCard).getByText('42.0% a year')).toBeInTheDocument();
    expect(within(growthCard).getByText(/spans a missing year/i)).toBeInTheDocument();

    const boardCard = screen.getByRole('article', { name: 'Directors' });
    expect(within(boardCard).getByText('Meera Joshi and Farah Khan')).toBeInTheDocument();

    // Things to check: 11 items, 4 checks and 7 notes, each badge says its word.
    expect(screen.getByRole('heading', { name: 'What to check before you rely on the numbers.' })).toBeInTheDocument();
    expect(screen.getByText('4 to look at closely')).toBeInTheDocument();
    expect(screen.getByText('7 for context')).toBeInTheDocument();
    const firstCheck = screen.getByRole('button', { name: /FY2023-24 looks like a unit mix-up/ });
    expect(firstCheck).toHaveTextContent('Check');
    expect(firstCheck).toHaveAttribute('aria-expanded', 'true');
    const secondCheck = screen.getByRole('button', { name: /No accounts for FY2020-21/ });
    expect(secondCheck).toHaveTextContent('Check');
    expect(secondCheck).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: /Annual returns are missing/ })).toBeInTheDocument();

    // The accessible value table carries every year in lakh of rupees.
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(11);
    const fy24 = within(table).getByRole('rowheader', { name: /FY24/ }).closest('tr');
    expect(fy24).not.toBeNull();
    if (fy24) {
      expect(within(fy24).getByText('₹891 lakh')).toBeInTheDocument();
      expect(within(fy24).getByText(/Unit assumed: crores \(×100\)/)).toBeInTheDocument();
    }
    const fy21 = within(table).getByRole('rowheader', { name: /FY21/ }).closest('tr');
    expect(fy21).not.toBeNull();
    if (fy21) {
      expect(within(fy21).getByText('No accounts in this file; slot left empty.')).toBeInTheDocument();
    }
    const fy25 = within(table).getByRole('rowheader', { name: /FY25/ }).closest('tr');
    expect(fy25).not.toBeNull();
    if (fy25) {
      expect(within(fy25).getByText('₹1,124.6 lakh')).toBeInTheDocument();
    }

    // Timeline lists every year with its filing IDs.
    expect(screen.getByRole('heading', { level: 3, name: 'FY2020-21' })).toBeInTheDocument();
    expect(screen.getAllByText('S1171').length).toBeGreaterThan(0);

    // The last section keeps the superseded revision, marked as such.
    const filingsHeading = screen.getByRole('heading', { name: /All 18 filings/ });
    expect(filingsHeading).toBeInTheDocument();
    const supersededRow = screen
      .getByRole('button', { name: /Accounts S1166, filed 27 Oct 2022\. Show raw values/ })
      .closest('li');
    expect(supersededRow).toHaveTextContent('Superseded');
    expect(supersededRow).toHaveTextContent('by S1171');
  });

  it('jumps to and highlights a year when its check is opened, and expands raw values', async () => {
    const user = userEvent.setup();
    render(<App />);

    const jump = screen.getByRole('button', { name: 'Show FY2023-24 on the timeline' });
    await user.click(jump);
    expect(document.getElementById('year-2023-24')).toHaveClass('is-flash');
    expect(vi.mocked(Element.prototype.scrollIntoView)).toHaveBeenCalled();

    // Tapping another check with a year opens it and moves the highlight.
    const secondCheck = screen.getByRole('button', { name: /No accounts for FY2020-21/ });
    await user.click(secondCheck);
    expect(secondCheck).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('year-2020-21')).toHaveClass('is-flash');
    expect(document.getElementById('year-2023-24')).not.toHaveClass('is-flash');

    // A check that spans several years jumps to the first year it names.
    const returnsCheck = screen.getByRole('button', { name: /Annual returns are missing/ });
    await user.click(returnsCheck);
    expect(returnsCheck).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('year-2018-19')).toHaveClass('is-flash');
    expect(document.getElementById('year-2020-21')).not.toHaveClass('is-flash');

    const rawButton = screen.getByRole('button', { name: /Accounts S1266.*Show raw values/ });
    const row = rawButton.closest('li');
    expect(row).not.toBeNull();
    const wrap = row?.querySelector('.filing-raw-wrap');
    expect(wrap).toHaveAttribute('inert');

    await user.click(rawButton);
    expect(wrap).not.toHaveAttribute('inert');
    expect(rawButton).toHaveAccessibleName(/Hide raw values/);
    if (wrap) {
      expect(within(wrap as HTMLElement).getByText('1124.6')).toBeInTheDocument();
    }

    // Collapsing again puts the raw panel back out of reach.
    await user.click(rawButton);
    expect(wrap).toHaveAttribute('inert');
  });
});

describe('loading another file', () => {
  it('explains an invalid file and keeps the story on screen', async () => {
    const user = userEvent.setup();
    render(<App />);

    const dialog = await openLoadPanel(user);
    const textarea = within(dialog).getByLabelText('Filings JSON');
    await user.click(textarea);
    await user.paste('{not json');
    await user.click(within(dialog).getByRole('button', { name: 'Read pasted JSON' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent('That is not valid JSON');
    expect(dialog).toHaveAttribute('open');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Tarangini Packaging');

    await user.clear(textarea);
    await user.paste(JSON.stringify({ hello: 'world' }));
    await user.click(within(dialog).getByRole('button', { name: 'Read pasted JSON' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('not in the expected shape');

    await user.clear(textarea);
    await user.paste('   ');
    await user.click(within(dialog).getByRole('button', { name: 'Read pasted JSON' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Nothing to read yet');

    await user.clear(textarea);
    await user.paste(NO_ACCOUNTS);
    await user.click(within(dialog).getByRole('button', { name: 'Read pasted JSON' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('No accounts to build a story from');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Tarangini Packaging');
  });

  it('renders a partial upload with a notice, then resets to the sample', async () => {
    const user = userEvent.setup();
    render(<App />);

    const dialog = await openLoadPanel(user);
    const textarea = within(dialog).getByLabelText('Filings JSON');
    await user.click(textarea);
    await user.paste(CUSTOM_PARTIAL);
    await user.click(within(dialog).getByRole('button', { name: 'Read pasted JSON' }));

    expect(dialog).not.toHaveAttribute('open');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Kestrel Boxes LLP has accounts for 2 of the 4 financial years on file, with figures from FY2022-23 to FY2023-24.',
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      '1 row was skipped because it could not be read.',
    );
    expect(document.querySelector('.source-chip-value')).toHaveTextContent('Pasted JSON');
    expect(screen.queryByRole('heading', { name: /Tarangini/ })).not.toBeInTheDocument();

    const checksHeading = screen.getByRole('heading', {
      name: 'What to check before you rely on the numbers.',
    });
    expect(checksHeading).toBeInTheDocument();
    // The new file starts with its own first check open and none of the old ones.
    const newChecks = screen.getAllByRole('button', { name: /^(Check|Note|Info)/ });
    expect(newChecks.length).toBeGreaterThan(0);
    expect(newChecks.filter((button) => button.getAttribute('aria-expanded') === 'true')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /FY2023-24 looks like a unit mix-up/ })).not.toBeInTheDocument();

    // Reset brings the sample back.
    const reopened = await openLoadPanel(user);
    await user.click(within(reopened).getByRole('button', { name: /Reset to sample/ }));

    expect(reopened).not.toHaveAttribute('open');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Tarangini Packaging');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(document.querySelector('.source-chip-value')).toHaveTextContent('Sample file');
  });

  it('labels a new upload as the source and reopens the panel clean', async () => {
    const user = userEvent.setup();
    render(<App />);

    const dialog = await openLoadPanel(user);
    const textarea = within(dialog).getByLabelText('Filings JSON');
    await user.click(textarea);
    await user.paste('{oops');
    await user.click(within(dialog).getByRole('button', { name: 'Read pasted JSON' }));
    expect(within(dialog).getByRole('alert')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(dialog).not.toHaveAttribute('open');

    const reopened = await openLoadPanel(user);
    expect(within(reopened).queryByRole('alert')).not.toBeInTheDocument();
    expect(within(reopened).getByLabelText('Filings JSON')).toHaveValue('');
  });
});
