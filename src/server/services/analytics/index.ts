import {
  NO_PINS,
  presetLabel,
  type CardPeriods,
  type PinnableSection,
  type Period,
  type PresetPeriod,
  presetDates,
  readStart,
  type IntervalGrain,
  type PeriodPreset,
  type DateWriter,
} from '@/lib/analytics/period';
import { categoriesPerIntervalDrillOrigin } from '@/lib/reporting/drill-origin';
import type { ServiceContext } from '../context';
import { swissToday } from '../fx/dates';
import { accountBalances } from './account-balances';
import { capitalMovements } from './capital-movements';
import { categoriesPerInterval, type CategoriesPerIntervalTable } from './categories-per-interval';
import { loadDataStart, type DataStart } from './data-start';
import type {
  AccountBalancesCard,
  CapitalMovementsCard,
  EurFxRateCard,
  IncomeByCategoryCard,
  IncomeVsExpenseCard,
  ProfitPerIntervalCard,
  SpendingByCategoryCard,
} from '@/lib/analytics/cards';
import type { SharedSections } from './figures';
import { eurFxRate } from './eur-fx-rate';
import { profitPerInterval } from './profit-per-interval';
import { incomeByCategory } from './income-by-category';
import { incomeVsExpense } from './income-vs-expense';
import { loadComparison } from './key-figure-change';
import { keyFigures, type AnalyticsKeyFigures } from './key-figures';
import { netWorthTrend } from './net-worth';
import { profitAndLoss, type AnalyticsProfitAndLoss } from './profit-and-loss';
import type { BridgeLoads } from './profit-and-loss-bridge';
import { recentTransactions, type RecentTransactions } from './recent-transactions';
import { spendingByCategory } from './spending-by-category';
import { lastCompleteMonthInsights, type SpendingInsights } from './spending-insights';
import { cardReading, offeredIntervals, readingOf, type AnalyticsReading } from './reading';

/**
 * The Analytics reporting service (GLOSSARY: Analytics, ADR-0016): the page's only data source.
 * Given a Period, it resolves it once into a reading (from a start date to today, at a grain,
 * split into intervals) and returns it with one promise per section, each started at once so the
 * page can stream every section in behind its own placeholder. Every section reads the reading,
 * never the Period.
 *
 * Each section drawn as a Card (GLOSSARY: Card) hands it what its mark draws (`AnalyticsCard`,
 * src/lib/analytics/cards.ts), its figures linked to their Drill-downs back to Analytics. Each is its own module here (`./<section>.ts`) built on the reporting engine, with
 * its own test file (`./<section>.test.ts`). Adding a section is that module, a field in
 * `AnalyticsSections` and a line in `loadAnalytics`; one drawn as a Card also adds its variant to
 * `AnalyticsCard`.
 */

/**
 * What a pinnable section says besides its figures (GLOSSARY: Card Period): the reading it was
 * read over, its own Period's when pinned, the page's otherwise.
 */
export interface SectionReading {
  reading: AnalyticsReading;
  isPinned: boolean;
  /**
   * The pinned Period in words, its preset's name ("Year to date"), for wherever the section's
   * sentence or captions speak of its Period; null while it follows the page's.
   */
  periodName: string | null;
}

/** A pinnable section's result: its figures, and the reading they were read over. */
export type Pinnable<Result> = Result & SectionReading;

/** Each section's promise, by name. */
export interface AnalyticsSections {
  keyFigures: Promise<AnalyticsKeyFigures>;
  spendingInsights: Promise<SpendingInsights>;
  recentTransactions: Promise<RecentTransactions>;
  incomeVsExpense: Promise<Pinnable<IncomeVsExpenseCard>>;
  capitalMovements: Promise<Pinnable<CapitalMovementsCard>>;
  accountBalances: Promise<AccountBalancesCard>;
  incomeByCategory: Promise<Pinnable<IncomeByCategoryCard>>;
  spendingByCategory: Promise<Pinnable<SpendingByCategoryCard>>;
  profitAndLoss: Promise<Pinnable<AnalyticsProfitAndLoss>>;
  profitPerInterval: Promise<Pinnable<ProfitPerIntervalCard>>;
  eurFxRate: Promise<Pinnable<EurFxRateCard>>;
}

export interface AnalyticsView {
  /** Today's Swiss date, the one every section reads at. */
  today: string;
  /** Each preset's dates in words, for the header to say at once when one is picked. */
  presetDates: Record<PeriodPreset, string>;
  /**
   * Whether there is a first Transaction (the data start): with none, every section reads nothing,
   * so there is nothing for a Critique prompt (GLOSSARY) to critique yet.
   */
  hasTransactions: boolean;
  /** Where the data starts: what decides whether a figure has an earlier one to compare with. */
  dataStart: DataStart;
  /**
   * What every section reads unless pinned: the page's Period resolved on today, cut to the data,
   * on the page with its Cards' pins.
   */
  reading: AnalyticsReading;
  /** Each pinnable section's reading: its Card Period's when pinned, the page's otherwise. */
  readingFor: (section: PinnableSection) => SectionReading;
  sections: AnalyticsSections;
}

/**
 * Each pinnable section's reading: over its Card Period when pinned (resolved from the same today
 * and first Transaction, `cardReading`), the page's otherwise.
 */
function sectionReadings(
  page: AnalyticsReading,
  dataStart: string | null,
): (section: PinnableSection) => SectionReading {
  return (section) => {
    const preset = page.page.cardPeriods[section];
    return preset === undefined
      ? { reading: page, isPinned: false, periodName: null }
      : {
          reading: cardReading(page, preset, dataStart),
          isPinned: true,
          periodName: presetLabel(preset, page.to),
        };
  };
}

/** A pinnable section started over its reading, its result saying which one. */
async function pinnable<Result>(
  read: SectionReading,
  load: (read: SectionReading) => Promise<Result>,
): Promise<Pinnable<Result>> {
  return { ...(await load(read)), ...read };
}

/** The pinnable sections' promises. */
type PinnableSections = Pick<
  AnalyticsSections,
  | 'incomeVsExpense'
  | 'capitalMovements'
  | 'incomeByCategory'
  | 'spendingByCategory'
  | 'profitAndLoss'
  | 'profitPerInterval'
  | 'eurFxRate'
>;

/**
 * Starts the pinnable sections, each over its reading (`sectionReadings`). Unpinned, Profit and
 * loss shares the Key figures' comparison and Net worth trend (`BridgeLoads`); pinned, it runs its
 * own.
 */
function loadPinnableSections(
  ctx: ServiceContext,
  readingFor: (section: PinnableSection) => SectionReading,
  shared: BridgeLoads,
  dataStart: DataStart,
  writeDate?: DateWriter,
): PinnableSections {
  return {
    incomeVsExpense: pinnable(readingFor('income-vs-expense'), ({ reading }) =>
      incomeVsExpense(ctx, reading),
    ),
    capitalMovements: pinnable(readingFor('capital-movements'), ({ reading }) =>
      capitalMovements(ctx, reading),
    ),
    incomeByCategory: pinnable(readingFor('income-by-category'), ({ reading }) =>
      incomeByCategory(ctx, reading),
    ),
    spendingByCategory: pinnable(readingFor('spending-by-category'), ({ reading }) =>
      spendingByCategory(ctx, reading),
    ),
    profitAndLoss: pinnable(readingFor('profit-and-loss'), ({ reading, isPinned }) =>
      profitAndLoss(
        ctx,
        reading,
        isPinned
          ? {
              comparison: loadComparison(ctx, reading, dataStart, writeDate),
              trend: netWorthTrend(ctx, reading, writeDate),
            }
          : shared,
      ),
    ),
    profitPerInterval: pinnable(readingFor('profit-per-interval'), ({ reading }) =>
      profitPerInterval(ctx, reading),
    ),
    eurFxRate: pinnable(readingFor('eur-fx-rate'), ({ reading }) => eurFxRate(ctx, reading)),
  };
}

/**
 * Starts every section of Analytics over a Period, once it is cut to the data: no Period, preset or
 * custom, starts before the first Transaction (`readingOf`; a custom Period's date moves, a preset
 * keeps its name, and the reading carries the effective Period). The sections' promises are not
 * awaited here: the page awaits each where it shows it. Key figures read the Account balances, Net
 * worth's trend and the Period's every flow, the Account balances shared with their own
 * section rather than run again; Key figures and Profit and loss share what their changes compare
 * with (`loadComparison`). Spending
 * Insights reads its own months: the last complete one and those before it, whatever the Period.
 *
 * A pinned section (GLOSSARY: Card Period, ADR-0018; `cardPeriods`, none by default) is read over
 * its own preset instead, resolved from the same today and first Transaction, so it is cut to the
 * data like any Period; its result names the reading it was read over. Every Drill-down, pinned or
 * not, leads back to the page with its Period and every pin (the readings' `page`). A pinned
 * Profit and loss runs its own comparison, over its own Comparison period.
 */
export async function loadAnalytics(
  ctx: ServiceContext,
  period: Period,
  cardPeriods: CardPeriods = NO_PINS,
  writeDate?: DateWriter,
): Promise<AnalyticsView> {
  const today = swissToday();
  const dataStart = await loadDataStart(ctx);
  const resolved = readingOf(period, today, dataStart.firstTransaction);
  const reading: AnalyticsReading = {
    ...resolved,
    page: { period: resolved.period, cardPeriods },
  };
  const balances = accountBalances(ctx, today);
  const sections: SharedSections = {
    balances,
    trend: netWorthTrend(ctx, reading, writeDate),
  };
  const comparison = loadComparison(ctx, reading, dataStart, writeDate);
  const readingFor = sectionReadings(reading, dataStart.firstTransaction);
  return {
    today,
    presetDates: presetDates(today, dataStart.firstTransaction, writeDate),
    hasTransactions: dataStart.firstTransaction !== null,
    dataStart,
    reading,
    readingFor,
    sections: {
      keyFigures: keyFigures(ctx, reading, sections, comparison),
      spendingInsights: lastCompleteMonthInsights(ctx, reading),
      recentTransactions: recentTransactions(ctx),
      accountBalances: balances,
      ...loadPinnableSections(
        ctx,
        readingFor,
        { comparison, trend: sections.trend },
        dataStart,
        writeDate,
      ),
    },
  };
}

/** Categories per interval's page: the reading over its Period, and its table's promise. */
export interface CategoriesPerIntervalView {
  /** Today's Swiss date, the one the table reads at. */
  today: string;
  /** Each preset's dates in words, for the header to say at once when one is picked. */
  presetDates: Record<PeriodPreset, string>;
  /** The page's Period resolved on today, cut to the data, split by the Interval applied. */
  reading: AnalyticsReading;
  /** The Intervals the Period may be split by, each giving two or more (ADR-0039). */
  offeredIntervals: IntervalGrain[];
  table: Promise<CategoriesPerIntervalTable>;
}

/**
 * Starts Categories per interval (GLOSSARY) over its page's Period, cut to the data as Analytics'
 * is (`readingOf`), split by the Interval chosen when the Period offers it (`offeredIntervals`),
 * else by the grain its length gives. The table's promise is not awaited here: the page awaits it
 * where it shows it. Every Drill-down leads back to the page with its Period and that Interval.
 */
export async function loadCategoriesPerInterval(
  ctx: ServiceContext,
  period: PresetPeriod,
  interval?: IntervalGrain,
  writeDate?: DateWriter,
): Promise<CategoriesPerIntervalView> {
  const today = swissToday();
  const dataStart = await loadDataStart(ctx);
  const from = readStart(period, today, dataStart.firstTransaction);
  const offered = offeredIntervals(from, today);
  // A choice the Period does not offer (one column) is set aside; the URL still keeps it.
  const applied = interval && offered.includes(interval) ? interval : undefined;
  const reading = readingOf(period, today, dataStart.firstTransaction, applied);
  return {
    today,
    presetDates: presetDates(today, dataStart.firstTransaction, writeDate),
    reading,
    offeredIntervals: offered,
    table: categoriesPerInterval(ctx, reading, categoriesPerIntervalDrillOrigin(period, applied)),
  };
}

export type { AnalyticsInterval, AnalyticsReading } from './reading';
export type { SectionStatus } from './figures';
export type { AnalyticsKeyFigures, KeyFigure, KeyFigureId } from './key-figures';
export type { KeyFigureChange } from './key-figure-change';
export type {
  AnalyticsProfitAndLoss,
  ProfitAndLossRow,
  ProfitAndLossPart,
  ProfitAndLossRowId,
} from './profit-and-loss';
export type { RecentTransaction, RecentTransactions } from './recent-transactions';
export { ACCOUNT_BALANCES } from './account-balances';
export { buildCritiquePrompt, CRITIQUE_PREAMBLE } from './critique-prompt';
export { CAPITAL_MOVEMENTS } from './capital-movements';
export {
  CATEGORIES_PER_INTERVAL,
  type CategoriesPerIntervalTable,
} from './categories-per-interval';
export { EUR_FX_RATE } from './eur-fx-rate';
export { INCOME_VS_EXPENSE } from './income-vs-expense';
export { KEY_FIGURES } from './key-figures';
export { PROFIT_AND_LOSS } from './profit-and-loss';
export { PROFIT_PER_INTERVAL } from './profit-per-interval';
export { INCOME_BY_CATEGORY } from './income-by-category';
export { SPENDING_BY_CATEGORY } from './spending-by-category';
export { SPENDING_INSIGHTS, type SpendingInsights } from './spending-insights';
