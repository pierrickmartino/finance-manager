import { analyticsAccountsHref, analyticsDrillUrl } from '@/lib/analytics/links';
import type { AccountBalancesCard } from '@/lib/analytics/cards';
import { periodCaption } from '@/lib/analytics/period';
import { BASE_CURRENCY } from '@/lib/currency';
import { listAccounts } from '../accounts';
import type { ServiceContext } from '../context';
import { getRateStatus } from '../fx';
import { lifePoliciesValuedBetween } from '../pension';
import { realEstateValuedBetween } from '../real-estate';
import { runReportQuery, type ReportTable } from '../reporting';
import type { SharedSections } from './figures';
import {
  flowsComparisonNote,
  netCashFlowChange,
  netWorthChange,
  netWorthPeriodChange,
  type Comparison,
  type KeyFigureChange,
} from './key-figure-change';
import {
  netCashFlowSparkline,
  netWorthSparkline,
  type SparklinePoint,
} from './key-figure-sparklines';
import { netWorthTrendDates } from './net-worth';
import type { AnalyticsReading } from './reading';

/**
 * Analytics' Key figures (spec #225, #204): the two figures that open the page. Net worth today,
 * loans counting against it, whatever the Period; then Net cash flow over the whole Period,
 * captioned with it: every flow in or out of the household, Capital and Unclassified Transactions
 * included, Transfers left out, as the Net cash flow Card and the Profit and loss's foot read it.
 * Income, Expense and Profit are the statement's rows below, not figures of their own.
 *
 * Each figure is one cell of the row: its label and amount, its link and what it leaves out, its
 * change and its sparkline.
 */

export const KEY_FIGURES = 'Key figures';

export type KeyFigureId = 'netWorth' | 'netCashFlow';

/** What a figure leaves out for want of an FX rate: Transactions, or Accounts for Net worth. */
export interface KeyFigureUnconverted {
  count: number;
  /** What is counted. */
  counted: 'Transaction' | 'Account';
}

/** One tile's figure. */
export interface KeyFigure {
  id: KeyFigureId;
  label: string;
  /** When the figure stands: "Today", or the Period ("Last 12 months", "1 Jan 2024 – today"). */
  caption: string;
  /** CHF minor units, signed: a Net cash flow below zero is money out. */
  value: number;
  /** Nothing to show: Net worth without an Account holding money. */
  isEmpty: boolean;
  /** Where the amount opens: its Drill-down, or the Accounts as of today for Net worth. */
  href: string;
  unconverted: KeyFigureUnconverted;
  /**
   * Net worth's change over the Period, the Profit and loss's foot: what its sparkline draws. Null
   * for Net cash flow, itself read over the Period, and when the data doesn't reach back.
   */
  periodChange: KeyFigureChange | null;
  /** Against the figure's earlier value; null when there is none to compare with. */
  change: KeyFigureChange | null;
  /** Why there is no change, where the reader should be told (`flowsComparisonNote`); else null. */
  changeNote: string | null;
  /** Net worth counted Real Estate at some time in the Period, whose Valuations move it. */
  hasRealEstate: boolean;
  /** Net worth counted Life policies at some time in the Period, whose entered values move it. */
  hasLifePolicies: boolean;
  /** Why the FX rates it is converted at are Stale; null when they are not, or it needs none. */
  staleReason: string | null;
  /** Its recent trend, a point per interval of the Period; the current one partial. */
  sparkline: SparklinePoint[];
}

export interface AnalyticsKeyFigures {
  /** Net worth, then Net cash flow: the row in order. */
  figures: KeyFigure[];
}

/** The Net worth trend the Net worth section reads: its last point stands at today. */
function netWorthToday(trend: ReportTable): number {
  return trend.rowTotals.at(-1) ?? 0;
}

/**
 * Every flow of the Period, a row per interval: Net cash flow's total, its sparkline and its
 * Drill-down. The Net cash flow Card's query.
 */
function runNetCashFlow(ctx: ServiceContext, reading: AnalyticsReading): Promise<ReportTable> {
  return runReportQuery(ctx, {
    dateRange: reading.range,
    rows: reading.grain,
    columns: null,
    includeCapital: true,
  });
}

/** Why the FX rates are Stale, when some Account needs one: CHF alone is never out of date. */
async function staleReasonOf(ctx: ServiceContext): Promise<string | null> {
  const [accounts, status] = await Promise.all([listAccounts(ctx), getRateStatus(ctx)]);
  return accounts.some(({ currency }) => currency !== BASE_CURRENCY) ? status.staleReason : null;
}

/**
 * Whether Net worth counts anything today. Pension assets alone draw the Account balances Card, but
 * never reach Net worth (ADR-0048).
 */
const isCounting = ({ net }: Pick<AccountBalancesCard, 'net'>): boolean =>
  net.accountCount + net.realEstateCount + net.lifePolicyCount > 0;

export async function keyFigures(
  ctx: ServiceContext,
  reading: AnalyticsReading,
  sections: SharedSections,
  comparisonLoad: Promise<Comparison>,
): Promise<AnalyticsKeyFigures> {
  const { from, to: today } = reading;
  // Net worth's change starts from its balance at the end of the day before the Period.
  const start = netWorthTrendDates(reading)[0] ?? from;
  const [flow, comparison, balances, trend, staleReason, valuedRealEstate, valuedLifePolicies] =
    await Promise.all([
      runNetCashFlow(ctx, reading),
      comparisonLoad,
      sections.balances,
      sections.trend,
      staleReasonOf(ctx),
      realEstateValuedBetween(ctx.db, start, today),
      lifePoliciesValuedBetween(ctx.db, start, today),
    ]);
  const netWorthValue = netWorthToday(trend);
  const netCashFlowValue = flow.total ?? 0;
  return {
    figures: [
      {
        id: 'netWorth',
        label: 'Net worth',
        caption: 'Today',
        value: netWorthValue,
        // Real Estate counts in Net worth even with no Account (ADR-0045).
        isEmpty: !isCounting(balances) && trend.rows.length === 0,
        href: analyticsAccountsHref(reading.page, today),
        unconverted: { count: balances.unconvertedCount, counted: 'Account' },
        periodChange: netWorthPeriodChange(comparison, trend, netWorthValue),
        change: netWorthChange(comparison, trend, netWorthValue),
        changeNote: null,
        hasRealEstate: valuedRealEstate.length > 0,
        hasLifePolicies: valuedLifePolicies.length > 0,
        staleReason,
        sparkline: netWorthSparkline(trend),
      },
      {
        id: 'netCashFlow',
        label: 'Net cash flow',
        caption: periodCaption(reading.period, { from, to: today }, comparison.writeDate),
        value: netCashFlowValue,
        isEmpty: false,
        href: analyticsDrillUrl(reading.page, flow.query, {}),
        unconverted: { count: flow.unconvertedCount, counted: 'Transaction' },
        periodChange: null,
        change: netCashFlowChange(comparison, netCashFlowValue),
        changeNote: flowsComparisonNote(comparison),
        hasRealEstate: false,
        hasLifePolicies: false,
        staleReason: null,
        sparkline: netCashFlowSparkline(flow, reading),
      },
    ],
  };
}
