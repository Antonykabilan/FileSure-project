import type { Story, StoryBuildResult, ValidationIssue } from '../types/filing';
import { detectAnomalies } from './anomalies';
import { calculateStory } from './calculate';
import { writeInsights } from './insights';
import { parseJsonText } from './load';
import { normalizeFilings } from './normalize';
import { resolveFilings } from './resolve';
import { validateDocument } from './validate';

function issueDetails(issues: ValidationIssue[], limit = 6): string[] {
  return issues
    .slice(0, limit)
    .map((issue) => `Row ${issue.row}: ${issue.message}`)
    .concat(issues.length > limit ? [`And ${issues.length - limit} more.`] : []);
}

/**
 * The single entry point for turning filing JSON text into a story.
 * parse -> validate -> normalise -> resolve -> detect anomalies -> calculate -> write insights.
 */
export function buildStory(text: string): StoryBuildResult {
  const loaded = parseJsonText(text);
  if (!loaded.ok) return { ok: false, error: loaded.error };

  const validated = validateDocument(loaded.value);
  if (!validated.ok) return { ok: false, error: validated.error };

  const normalized = normalizeFilings(validated.rows);
  if (normalized.length === 0) {
    return {
      ok: false,
      error: {
        code: 'no-usable-filings',
        title: 'No usable filings were found',
        message:
          validated.rawRowCount === 0
            ? 'The "filings" list is empty.'
            : `None of the ${validated.rawRowCount} rows could be read.`,
        details: issueDetails(validated.issues),
      },
    };
  }

  const resolved = resolveFilings(normalized);
  const anomalies = detectAnomalies(normalized, resolved);
  const calculated = calculateStory(resolved, anomalies);

  if (calculated.accountsCount === 0) {
    return {
      ok: false,
      error: {
        code: 'no-accounts',
        title: 'No accounts to build a story from',
        message:
          'This file has other filings, but no readable Accounts row with a financial year, revenue and profit.',
        details: [
          ...issueDetails(validated.issues, 4),
          'Add at least one Accounts filing, then load the file again.',
        ],
      },
    };
  }

  const insights = writeInsights({
    company: validated.company,
    note: validated.note,
    rawRowCount: validated.rawRowCount,
    issues: validated.issues,
    uniqueCount: resolved.uniqueFilings.length,
    normalizedFilings: normalized,
    resolved,
    anomalies,
    calculated,
  });

  const story: Story = {
    company: validated.company,
    note: validated.note,
    headline: insights.headline,
    kpis: {
      latestRevenue: calculated.latestRevenue,
      latestProfit: calculated.latestProfit,
      revenueGrowth: calculated.revenueGrowth,
      directors: insights.directorsKpi,
    },
    checks: insights.checks,
    figures: calculated.figures,
    marginPoints: calculated.marginPoints,
    waterfall: calculated.waterfall,
    timeline: insights.timeline,
    people: insights.people,
    filings: insights.filings,
    notices: insights.notices,
    meta: insights.meta,
  };

  return { ok: true, story };
}
