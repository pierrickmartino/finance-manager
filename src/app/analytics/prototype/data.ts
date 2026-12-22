import 'server-only';
import { analyticsHref, periodDates, presetPeriod, unpinnedPage } from '@/lib/analytics/period';
import { QUICK_PERIOD_PRESETS, presetShortLabel, type PresetPeriod } from '@/lib/analytics/period';
import type { AccountBalancesCard, EurFxRateCard } from '@/lib/analytics/cards';
import type { IntervalFact } from '@/lib/reporting/interval-facts';
import { spendingBars, spendingInsight, type SpendingBar } from '@/lib/reporting/overview';
import { transactionName } from '@/app/transactions/transaction-display';
import type { ServiceContext } from '@/server/services/context';
import {
  loadAnalytics,
  loadCategoriesPerInterval,
  type AnalyticsView,
  type KeyFigure,
  type ProfitAndLossRow,
} from '@/server/services/analytics';

/**
 * PROTOTYPE, throwaway. What the three variants draw: Analytics' own figures, awaited and flattened
 * into one serializable object. Card pins are ignored, so every series shares one time axis.
 */

export interface ProtoInterval {
  key: string;
  label: string;
  short: string;
  isPartial: boolean;
  isToDate: boolean;
}

export interface ProtoCell {
  value: number;
  href: string | null;
}

export interface ProtoCategory {
  key: string;
  name: string;
  group: string;
  isUnclassified: boolean;
  /** Spent, positive, CHF minor units. */
  total: number;
  href: string;
  cells: ProtoCell[];
}

export interface ProtoData {
  dates: string;
  grain: string;
  periods: { id: string; label: string; href: string; isCurrent: boolean }[];
  intervals: ProtoInterval[];
  netWorth: KeyFigure;
  netCashFlow: KeyFigure;
  /** Net worth at the Period's start, then at each interval's end (the last is today). */
  worthStart: number;
  worthEnds: number[];
  rows: ProfitAndLossRow[];
  /** A statement row's Drill-down for one interval, by row id then interval index. */
  rowHrefs: Record<string, (string | null)[]>;
  categories: ProtoCategory[];
  facts: IntervalFact[];
  insight: {
    headline: string;
    detail: [string, string, string];
    bars: SpendingBar[];
    averageShare: number;
  } | null;
  balances: AccountBalancesCard;
  fx: EurFxRateCard;
  recent: { id: string; name: string; date: string; amount: number; currency: string }[];
}

const EMPTY: ProtoCell = { value: 0, href: null };

async function categoriesOf(
  ctx: ServiceContext,
  period: PresetPeriod,
  intervals: ProtoInterval[],
): Promise<ProtoCategory[]> {
  const { heatmap } = await (await loadCategoriesPerInterval(ctx, period)).table;
  const at = new Map(heatmap.columns.map((column, index) => [column.key, index]));
  type Row = (typeof heatmap.sections)[number]['groups'][number]['children'][number];
  const toCategory = (row: Row, group: string, isUnclassified: boolean): ProtoCategory => ({
    key: row.key,
    name: isUnclassified ? 'Unclassified' : row.name,
    group,
    isUnclassified,
    total: Math.abs(row.total ?? 0),
    href: row.totalHref,
    cells: intervals.map(({ key }) => {
      const cell = row.cells[at.get(key) ?? -1];
      return cell ? { value: Math.abs(cell.value), href: cell.href } : EMPTY;
    }),
  });
  const spending = heatmap.sections.find((section) => section.label === 'Expense')?.groups ?? [];
  const named = spending.flatMap((group) =>
    group.children.map((row) => toCategory(row, group.subtotal.label, false)),
  );
  const unclassified = (heatmap.unclassified?.rows ?? [])
    .filter((row) => row.key.endsWith('Money out'))
    .map((row) => toCategory(row, 'To classify', true));
  return [...named, ...unclassified].toSorted((a, b) => b.total - a.total);
}

export async function loadProto(
  ctx: ServiceContext,
  period: PresetPeriod,
  variant: string,
): Promise<{ data: ProtoData; view: AnalyticsView }> {
  const view = await loadAnalytics(ctx, period);
  const { sections, reading } = view;
  const intervals = reading.intervals.map(({ key, label, isPartial, isToDate }): ProtoInterval => ({
    key,
    label,
    short: label.replace(/ \d{4}$/, ''),
    isPartial,
    isToDate,
  }));
  const [figures, pnl, perInterval, spending, balances, fx, recent, categories] = await Promise.all(
    [
      sections.keyFigures,
      sections.profitAndLoss,
      sections.profitPerInterval,
      sections.spendingInsights,
      sections.accountBalances,
      sections.eurFxRate,
      sections.recentTransactions,
      categoriesOf(ctx, period, intervals),
    ],
  );
  const [netWorth, netCashFlow] = figures.figures as [KeyFigure, KeyFigure];
  const worth = netWorth.sparkline.map((point) => point.value);
  const at = new Map(perInterval.heatmap.columns.map((column, index) => [column.key, index]));
  const flow = spending.flow;
  const told = flow && spendingInsight(flow.months, flow.period);
  const bars = flow && spendingBars(flow.months);
  const withVariant = (href: string) =>
    `${href}${href.includes('?') ? '&' : '?'}variant=${variant}`;

  const data: ProtoData = {
    dates: periodDates(reading),
    grain: reading.grain,
    periods: QUICK_PERIOD_PRESETS.map((preset) => ({
      id: preset,
      label: presetShortLabel(preset),
      href: withVariant(analyticsHref(unpinnedPage(presetPeriod(preset)))),
      isCurrent: preset === period.preset,
    })),
    intervals,
    netWorth,
    netCashFlow,
    worthStart: worth[0] ?? 0,
    // One end per interval, read from the last back: the first point is the Period's start.
    worthEnds: intervals.map((_, i) => worth[worth.length - intervals.length + i] ?? 0),
    rows: pnl.rows,
    rowHrefs: Object.fromEntries(
      perInterval.heatmap.rows.map((row) => [
        row.key,
        intervals.map(({ key }) => row.cells[at.get(key) ?? -1]?.href ?? null),
      ]),
    ),
    categories,
    facts: perInterval.facts,
    insight: told && bars ? { ...told, bars: bars.bars, averageShare: bars.averageShare } : null,
    balances,
    fx,
    recent: recent.map((transaction) => ({
      id: transaction.id,
      name: transactionName(transaction),
      date: transaction.bookingDate,
      amount: transaction.amountMinor,
      currency: transaction.currency,
    })),
  };
  return { data, view };
}
