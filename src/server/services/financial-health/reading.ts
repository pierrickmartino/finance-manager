import type { DateWriter } from '@/lib/analytics/period';
import type {
  DimensionId,
  DimensionOf,
  FinancialIndicator,
} from '@/lib/financial-health/indicator';
import type { AccountBalancesCard } from '@/lib/analytics/cards';
import type { HeldBalances } from '../analytics/account-balances';
import type { DataStart } from '../analytics/data-start';
import type { Comparison } from '../analytics/key-figure-change';
import type { AnalyticsProfitAndLoss } from '../analytics/profit-and-loss';
import type { AnalyticsReading } from '../analytics/reading';
import type { ServiceContext } from '../context';
import type { MortgagesOverview } from '../mortgages';
import type { ReportTable } from '../reporting';
import type { BalanceConfidence } from './balance-confidence';
import type { FlowConfidence } from './flow-confidence';
import type { MonthlyFigures } from './monthly';
import type { Naming } from './naming';

/**
 * What every dimension reads: the page's Period resolved on today, and what more than one of them
 * needs, each started once and shared. A dimension loads what only it needs itself.
 */
export interface HealthReading {
  ctx: ServiceContext;
  /** Today's Swiss date. */
  today: string;
  /** The Period, cut to the data; its Drill-downs lead back to Financial health. */
  reading: AnalyticsReading;
  /** How the page writes its dates; in words without one. */
  writeDate?: DateWriter;
  /** How its texts call the household's Accounts, Mortgages and the rest. */
  naming: Naming;
  /** What changes are compared with: the Comparison period, and how far back the data goes. */
  comparison: Promise<Comparison>;
  /** Analytics' Net worth trend: at the end of the day before the Period first, today last. */
  netWorthTrend: Promise<ReportTable>;
  /** Analytics' own statement over the Period, against its Comparison period. */
  profitAndLoss: Promise<AnalyticsProfitAndLoss>;
  /** Income, Expense and Profit in each calendar month of the Period, and over its complete ones. */
  monthly: Promise<MonthlyFigures>;
  /** When the Transactions start: what says how many complete months there are. */
  dataStart: DataStart;
  /** Analytics' Account balances Card, today. */
  accountBalances: Promise<AccountBalancesCard>;
  /** What that Card counts, Account by Account and Life policy by Life policy. */
  heldBalances: Promise<HeldBalances>;
  /** What the Mortgages page shows, today. */
  mortgages: Promise<MortgagesOverview>;
  /** Data confidence of an indicator read from Transactions, over the dates it reads. */
  flowConfidence: FlowConfidence;
  /** Data confidence of an indicator read from today's balances, over the sides it reads. */
  balanceConfidence: BalanceConfidence;
}

/** An indicator as its module returns it: the entry point names its dimension. */
export type Indicator = Omit<FinancialIndicator, 'dimension'>;

/** What a dimension's module returns; the entry point names it. */
export type DimensionResult<Id extends DimensionId> = Omit<
  DimensionOf<Id>,
  'id' | 'label' | 'indicators'
> & { indicators: readonly Indicator[] };

/** Each dimension's module: its indicators over a reading, and what it alone draws. */
export type DimensionLoaders = {
  readonly [Id in DimensionId]: (health: HealthReading) => Promise<DimensionResult<Id>>;
};
