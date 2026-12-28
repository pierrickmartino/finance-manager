import { NO_PINS, type CardPeriods, type Period } from '@/lib/analytics/period';
import { listAccountBalances, type AccountBalance } from '../../accounts/balances';
import type { ServiceContext } from '../../context';
import { loadAnalytics, type AnalyticsView } from '..';
import { accountBalancesSection } from './account-balances';
import { capitalMovementsSection } from './capital-movements';
import { loadEarlier, type EarlierSections } from './earlier';
import { eurFxRateSection } from './eur-fx-rate';
import { incomeByCategorySection } from './income-by-category';
import { keyFiguresSection } from './key-figures';
import { profitAndLossSection } from './profit-and-loss';
import { profitPerIntervalSection } from './profit-per-interval';
import { spendingByCategorySection } from './spending-by-category';
import { spendingInsightsSection } from './spending-insights';

/**
 * The Critique prompt (GLOSSARY, ADR-0040): text built from Analytics as read, for the
 * reader to copy into an AI assistant of their choice. It is built from `loadAnalytics` over the
 * page's Period and Card Periods, and the existing `listAccountBalances` for the Account rows the
 * page's Card sums by Bank, so its figures and Periods are the page's. Its one addition is what the
 * breakdowns by Category were over their Comparison period (`loadEarlier`), read by the same services.
 * It carries figures only: no Transaction, Payee, Bank, IBAN or account number.
 *
 * The text is English Markdown: the fixed preamble, then one `##` section per Card, in page order.
 * Each section is built by its own `CritiqueSection` (`./<section>.ts`) from what was read, with
 * no reads of its own; adding a section is that module and its line in `SECTIONS`.
 */

/**
 * What the prompt asks of the assistant, before any figure. Fixed and in English: no part of it
 * can be set in the app (ADR-0040).
 */
export const CRITIQUE_PREAMBLE = [
  'Please critique the finances of a Swiss household. The figures below come from its own finance app, as its Analytics page shows them; each section states the period it covers. Amounts are in Swiss francs (CHF), rounded to whole francs; money out is negative unless a section says otherwise.',
  '',
  'Critique our income, spending, savings and trends: what looks healthy, what looks worrying, and what we could do differently. Flag anything that looks like a data gap, such as a missing month, an Account that seems out of date, or figures that do not add up.',
].join('\n');

/**
 * What every section is built from: the page's view, each Account's balance today (Account
 * balances' per-Account lines, which the page's Card only sums by Bank), and the breakdowns over
 * their Comparison period, read once for the prompt.
 */
export interface CritiqueInput extends AnalyticsView {
  accountBalances: readonly AccountBalance[];
  earlier: EarlierSections;
}

/**
 * One `##` section of the prompt, built from what was read: its heading, then its text. It reads
 * nothing itself; it only awaits the sections already started.
 */
export type CritiqueSection = (input: CritiqueInput) => Promise<string>;

/** The prompt's sections, in the order the page shows their Cards. */
const SECTIONS: readonly CritiqueSection[] = [
  keyFiguresSection,
  profitAndLossSection,
  spendingInsightsSection,
  accountBalancesSection,
  incomeByCategorySection,
  spendingByCategorySection,
  capitalMovementsSection,
  profitPerIntervalSection,
  eurFxRateSection,
];

/**
 * Builds the Critique prompt over a Period and its Card Periods (none by default), as Analytics
 * reads them, with each Account's balance today. Every section `loadAnalytics` and `loadEarlier`
 * start is settled before the text is returned or a failure thrown, those the prompt leaves out included, so no
 * query outlives the request.
 */
export async function buildCritiquePrompt(
  ctx: ServiceContext,
  period: Period,
  cardPeriods: CardPeriods = NO_PINS,
): Promise<string> {
  const view = await loadAnalytics(ctx, period, cardPeriods);
  const earlier = loadEarlier(ctx, view);
  const settled = Promise.allSettled([...Object.values(view.sections), ...Object.values(earlier)]);
  try {
    const accountBalances = await listAccountBalances(ctx, { date: view.today });
    const input: CritiqueInput = { ...view, accountBalances, earlier };
    const sections = await Promise.all(SECTIONS.map((build) => build(input)));
    return `${[CRITIQUE_PREAMBLE, ...sections].join('\n\n')}\n`;
  } finally {
    await settled;
  }
}
