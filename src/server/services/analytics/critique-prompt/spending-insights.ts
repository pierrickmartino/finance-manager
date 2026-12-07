import { spendingBars, spendingInsight, type InsightFlow } from '@/lib/reporting/overview';
import type { AnalyticsView } from '..';
import { SPENDING_INSIGHTS } from '../spending-insights';
import { chf } from './words';

/**
 * The Critique prompt's spending insight (spec #411, user story 18; ticket #413): the last complete
 * month's spending against the complete months before it, whatever the Period (ADR-0016), labelled
 * with that month. It says what the Card says: its sentence (`spendingInsight`), then the month's
 * spending and the average its bars are set against (`spendingBars`). Without two complete months
 * it says why, as the page does.
 */

const NO_DATA = 'No income or expense yet, so no month to compare.';
const TOO_FEW_MONTHS = 'Not enough complete months yet to compare: the insight needs two.';

/** The insight's lines, or null without two complete months to compare. */
function insightLines({ months, period }: InsightFlow): string[] | null {
  const insight = spendingInsight(months, period);
  const bars = spendingBars(months);
  const latest = bars?.bars.at(-1);
  if (!insight || !bars || !latest) return null;
  const before = bars.bars.length - 1;
  return [
    `Month: ${latest.label}, the last complete month. This section does not follow the Period: it sets that month's spending against the complete months before it. Spending is shown as a positive amount.`,
    '',
    `${insight.headline} ${insight.detail.join('')}`,
    '',
    `- Spending in ${latest.label}: ${chf(latest.expense)}.`,
    `- Monthly average of the ${before} complete month${before === 1 ? '' : 's'} before it: ${chf(Math.round(bars.average))}.`,
  ];
}

export async function spendingInsightsSection({ sections }: AnalyticsView): Promise<string> {
  const { flow, isEmpty } = await sections.spendingInsights;
  const lines = flow && insightLines(flow);
  const body = lines ?? [isEmpty ? NO_DATA : TOO_FEW_MONTHS];
  return [`## ${SPENDING_INSIGHTS}`, '', ...body].join('\n');
}
