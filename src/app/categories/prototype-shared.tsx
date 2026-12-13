/**
 * PROTOTYPE (throwaway): small marks and rows shared by the /categories variants. No layout lives
 * here: each variant owns its own.
 */
import Link from 'next/link';
import { CHART_PALETTE } from '@/components/chart-palette';
import type { Formatter } from '@/lib/format';
import { searchValues, transactionsHref } from '@/lib/transactions/links';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import type { TransactionListItem } from '@/server/services/transactions';
import { categoryText } from '@/app/transactions/transaction-display';
import type { ProtoInterval, ProtoSeries } from './prototype-data';

export const seriesColor = (index: number): string =>
  CHART_PALETTE.series[index % CHART_PALETTE.series.length]!;

export const chf = (fmt: Formatter, minor: number): string =>
  fmt.amount(minor, { currency: BASE_CURRENCY });

/** 123456 minor → "1.2k". */
export function compact(minor: number): string {
  const value = Math.abs(minor) / 100;
  const sign = minor < 0 ? '−' : '';
  if (value >= 1000) return `${sign}${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  return `${sign}${Math.round(value)}`;
}

export function categoryTransactionsHref(
  categoryId: string,
  dates?: { from: string; to: string },
): string {
  return transactionsHref(searchValues({ categoryId, ...(dates ?? {}) }));
}

/** A tiny line of the values, zero at the foot. */
export function Sparkline({
  values,
  color = 'currentColor',
  className = 'h-6 w-20',
}: {
  values: number[];
  color?: string;
  className?: string;
}) {
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const step = values.length > 1 ? 100 / (values.length - 1) : 0;
  const points = values
    .map((value, i) => `${(i * step).toFixed(2)},${(30 - ((value - min) / span) * 28).toFixed(2)}`)
    .join(' ');
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden className={className}>
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Bars per Interval, each stacked by series (negatives left out of the stack), hatched when the
 * Interval is partial. `focus` dims every series but one.
 */
export function StackedBars({
  intervals,
  series,
  focus,
  fmt,
  height = 'h-40',
  hrefFor,
}: {
  intervals: ProtoInterval[];
  series: ProtoSeries[];
  focus?: string;
  fmt: Formatter;
  height?: string;
  hrefFor?: (interval: ProtoInterval) => string;
}) {
  const totals = intervals.map((_, i) =>
    series.reduce((sum, s) => sum + Math.max(0, s.values[i]!), 0),
  );
  const max = Math.max(1, ...totals);
  const labelEvery = intervals.length > 12 ? 3 : intervals.length > 8 ? 2 : 1;
  return (
    <figure className="flex flex-col gap-1">
      <div className={`flex items-end gap-1 ${height} border-b border-rule-strong`}>
        {intervals.map((interval, i) => {
          const bar = (
            <div
              className={`flex h-full flex-col-reverse ${interval.isPartial ? 'opacity-60' : ''}`}
              title={`${interval.label}${interval.isPartial ? ' (partial)' : ''}: ${chf(fmt, totals[i]!)}`}
            >
              {series.map((s, si) => {
                const value = Math.max(0, s.values[i]!);
                if (value === 0) return null;
                return (
                  <div
                    key={s.id}
                    style={{
                      height: `${(value / max) * 100}%`,
                      background: seriesColor(si),
                      opacity: focus && focus !== s.id ? 0.18 : 1,
                    }}
                    className="w-full first:rounded-b-none last:rounded-t-sm"
                  />
                );
              })}
            </div>
          );
          return hrefFor ? (
            <Link
              key={interval.key}
              href={hrefFor(interval)}
              className="h-full min-w-0 flex-1 hover:brightness-125"
            >
              {bar}
            </Link>
          ) : (
            <div key={interval.key} className="h-full min-w-0 flex-1">
              {bar}
            </div>
          );
        })}
      </div>
      <div className="flex gap-1 text-[10px] text-muted">
        {intervals.map((interval, i) => (
          <span key={interval.key} className="min-w-0 flex-1 truncate text-center">
            {(intervals.length - 1 - i) % labelEvery === 0 ? interval.label : ''}
          </span>
        ))}
      </div>
    </figure>
  );
}

export function TransactionRows({
  transactions,
  fmt,
  dense = false,
}: {
  transactions: TransactionListItem[];
  fmt: Formatter;
  dense?: boolean;
}) {
  if (transactions.length === 0) {
    return (
      <p className="px-4 py-6 text-center text-sm text-muted">No Transactions in the Period.</p>
    );
  }
  return (
    <ul className="divide-y divide-rule">
      {transactions.map((transaction) => (
        <li
          key={transaction.id}
          className={`flex items-center gap-4 px-4 text-sm ${dense ? 'py-1.5' : 'py-2.5'}`}
        >
          <span className="w-20 shrink-0 text-muted tabular-nums">
            {fmt.date(transaction.bookingDate)}
          </span>
          <Link
            href={`/transactions/${transaction.id}`}
            className="min-w-0 flex-1 truncate hover:underline"
          >
            {transaction.payee?.name ?? (transaction.rawDescription || '(no description)')}
            {!dense && (
              <span className="block truncate text-xs text-muted">
                {transaction.accountName} · {categoryText(transaction)}
              </span>
            )}
          </Link>
          <span
            className={`shrink-0 tabular-nums ${transaction.amountMinor > 0 ? 'text-positive' : ''}`}
          >
            {fmt.amount(transaction.amountMinor, { currency: transaction.currency })}
          </span>
        </li>
      ))}
    </ul>
  );
}
