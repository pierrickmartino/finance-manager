import { NO_PINS, type CardPeriods, type Period } from '@/lib/analytics/period';
import { listAccountBalances, type AccountBalance } from '../../accounts/balances';
import type { ServiceContext } from '../../context';
import { type FinancialHealthView, loadFinancialHealth } from '../../financial-health';
import { BY_KIND } from '../../financial-health/naming';
import { loadAnalytics, type AnalyticsView } from '..';
import { accountBalancesSection } from './account-balances';
import { capitalMovementsSection } from './capital-movements';
import { eurFxRateSection } from './eur-fx-rate';
import { financialHealthSection } from './financial-health';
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
 * page's Card sums by Bank: no queries of its own, so its figures and Periods are the page's. Its
 * last section is Financial health over the page's Period, from `loadFinancialHealth`, its page's
 * own service (ADR-0062). It carries figures only: no Transaction, Payee, Bank, IBAN or account
 * number.
 *
 * The text is English Markdown: the fixed preamble, then one `##` section per Card, in page order,
 * then Financial health.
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
 * balances' per-Account lines, which the page's Card only sums by Bank), and Financial health over
 * the page's Period with nothing named, read once for the prompt.
 */
export interface CritiqueInput extends AnalyticsView {
  accountBalances: readonly AccountBalance[];
  financialHealth: FinancialHealthView;
}

/**
 * One `##` section of the prompt, built from what was read: its heading, then its text. It reads
 * nothing itself; it only awaits the view's sections.
 */
export type CritiqueSection = (input: CritiqueInput) => Promise<string>;

/** The prompt's sections, in the order the page shows their Cards, then Financial health. */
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
  financialHealthSection,
];

/**
 * Builds the Critique prompt over a Period and its Card Periods (none by default), as Analytics
 * reads them, with each Account's balance today and Financial health over the Period. Every section
 * `loadAnalytics` starts, and Financial health, is settled before the text is returned or a failure
 * thrown, those the prompt leaves out included, so no query outlives the request.
 */
export async function buildCritiquePrompt(
  ctx: ServiceContext,
  period: Period,
  cardPeriods: CardPeriods = NO_PINS,
): Promise<string> {
  const view = await loadAnalytics(ctx, period, cardPeriods);
  const loadedHealth = loadFinancialHealth(ctx, period, undefined, BY_KIND);
  const settled = Promise.allSettled([
    ...Object.values(view.sections),
    loadedHealth.then(({ health }) => health),
  ]);
  try {
    const financialHealth = await loadedHealth;
    const accountBalances = await listAccountBalances(ctx, { date: view.today });
    const input: CritiqueInput = { ...view, accountBalances, financialHealth };
    const sections = await Promise.all(SECTIONS.map((build) => build(input)));
    return `${[CRITIQUE_PREAMBLE, ...sections].join('\n\n')}\n`;
  } finally {
    await settled;
  }
}
