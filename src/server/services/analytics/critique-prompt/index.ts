import { NO_PINS, type CardPeriods, type Period } from '@/lib/analytics/period';
import type { ServiceContext } from '../../context';
import { loadAnalytics, type AnalyticsView } from '..';
import { accountBalancesSection } from './account-balances';
import { keyFiguresSection } from './key-figures';
import { profitAndLossSection } from './profit-and-loss';
import { profitPerIntervalSection } from './profit-per-interval';
import { spendingByCategorySection } from './spending-by-category';
import { spendingInsightsSection } from './spending-insights';

/**
 * The Critique prompt (GLOSSARY, ADR-0040; spec #411): text built from Analytics as read, for the
 * reader to copy into an AI assistant of their choice. It is built from `loadAnalytics` over the
 * page's Period and Card Periods, never from queries of its own, so its figures and Periods are
 * the page's. It carries figures only: no Transaction, Payee, Bank, IBAN or account number.
 *
 * The text is English Markdown: the fixed preamble, then one `##` section per Card, in page order.
 * Each section is built by its own `CritiqueSection` (`./<section>.ts`) from the page's view;
 * adding a section is that module and its line in `SECTIONS`.
 */

/**
 * What the prompt asks of the assistant, before any figure. Fixed and in English: no part of it
 * can be set in the app (ADR-0040).
 */
export const CRITIQUE_PREAMBLE = [
  'Please critique the finances of a Swiss household. The figures below come from its own finance app, as its Analytics page shows them; each section states the period it covers. Amounts are in Swiss francs (CHF), rounded to whole francs; money out is negative unless a section says otherwise.',
  '',
  'Critique our spending, savings and trends: what looks healthy, what looks worrying, and what we could do differently. Flag anything that looks like a data gap, such as a missing month, an Account that seems out of date, or figures that do not add up.',
].join('\n');

/**
 * One `##` section of the prompt, built from the page's view: its heading, then its text. The
 * context is for a section the page reads beside `loadAnalytics` through an existing service
 * (Account balances' per-Account lines), never for queries of its own.
 */
export type CritiqueSection = (view: AnalyticsView, ctx: ServiceContext) => Promise<string>;

/** The prompt's sections, in the order the page shows their Cards. */
const SECTIONS: readonly CritiqueSection[] = [
  keyFiguresSection,
  profitAndLossSection,
  spendingInsightsSection,
  accountBalancesSection,
  spendingByCategorySection,
  profitPerIntervalSection,
];

/**
 * Builds the Critique prompt over a Period and its Card Periods (none by default), as Analytics
 * reads them. Every section `loadAnalytics` starts is settled before the text is returned or a
 * failure thrown, those the prompt leaves out included, so no query outlives the request.
 */
export async function buildCritiquePrompt(
  ctx: ServiceContext,
  period: Period,
  cardPeriods: CardPeriods = NO_PINS,
): Promise<string> {
  const view = await loadAnalytics(ctx, period, cardPeriods);
  const settled = Promise.allSettled(Object.values(view.sections));
  try {
    const sections = await Promise.all(SECTIONS.map((build) => build(view, ctx)));
    return `${[CRITIQUE_PREAMBLE, ...sections].join('\n\n')}\n`;
  } finally {
    await settled;
  }
}
