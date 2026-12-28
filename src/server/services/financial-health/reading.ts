import type { DateWriter } from '@/lib/analytics/period';
import type {
  DimensionId,
  FinancialIndicator,
  HealthDimension,
} from '@/lib/financial-health/indicator';
import type { AccountBalancesCard } from '@/lib/analytics/cards';
import type { HeldBalances } from '../analytics/account-balances';
import type { DataStart } from '../analytics/data-start';
import type { AnalyticsProfitAndLoss } from '../analytics/profit-and-loss';
import type { AnalyticsReading } from '../analytics/reading';
import type { ServiceContext } from '../context';
import type { BalanceConfidence } from './balance-confidence';
import type { FlowConfidence } from './flow-confidence';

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
  /** Analytics' own statement over the Period, against its Comparison period. */
  profitAndLoss: Promise<AnalyticsProfitAndLoss>;
  /** When the Transactions start: what says how many complete months there are. */
  dataStart: DataStart;
  /** Analytics' Account balances Card, today. */
  accountBalances: Promise<AccountBalancesCard>;
  /** What that Card counts, Account by Account and Life policy by Life policy. */
  heldBalances: Promise<HeldBalances>;
  /** Data confidence of an indicator read from Transactions, over the dates it reads. */
  flowConfidence: FlowConfidence;
  /** Data confidence of an indicator read from today's balances, over the sides it reads. */
  balanceConfidence: BalanceConfidence;
}

/** What a dimension's module returns; the entry point names it. */
export type DimensionResult = Omit<HealthDimension, 'id' | 'label' | 'indicators'> & {
  indicators: readonly Omit<FinancialIndicator, 'dimension'>[];
};

/** A dimension's module: its indicators over a reading. */
export type DimensionLoader = (health: HealthReading) => Promise<DimensionResult>;

export type DimensionLoaders = Readonly<Record<DimensionId, DimensionLoader>>;
