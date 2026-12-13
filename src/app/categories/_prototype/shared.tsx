/**
 * PROTOTYPE — throwaway. Three 3-column layouts of the /categories page, Transactions in the
 * middle column, switchable via `?variant=` (A, B, C; `current` = today's page) on the existing
 * route. Read-only: no edit forms, no mutations. Delete this folder once a layout wins.
 */
import Link from 'next/link';
import type { Formatter } from '@/lib/format';
import type {
  Category,
  CategoryGroup,
  CategoryGroupTotal,
  CategoryTotal,
} from '@/server/services/categories';
import type { TransactionListItem } from '@/server/services/transactions';
import { categoryText } from '@/app/transactions/transaction-display';
import { categoriesSearchParams, type CategoriesPageLocation } from '../location';
import { seriesColor } from '../stacked-bars';
import type { ChartSeries } from '../category-interval-chart';

export const PROTOTYPE_VARIANTS = ['A', 'B', 'C', 'current'] as const;
export type PrototypeVariant = (typeof PROTOTYPE_VARIANTS)[number];
export const VARIANT_NAMES: Record<PrototypeVariant, string> = {
  A: 'Groups · Transactions · Group panel',
  B: 'Tree · Ledger by month · Breakdown',
  C: 'Categories · Table · Inspector',
  current: 'Current page',
};
export const VARIANT_COOKIE = 'proto-categories-variant';

export function variantOf(value: unknown): PrototypeVariant | undefined {
  return PROTOTYPE_VARIANTS.find((variant) => variant === value);
}

export interface VariantProps {
  groups: CategoryGroup[];
  selected: CategoryGroup | undefined;
  focus: Category | undefined;
  /** Each Category's total over the Period. */
  totals: ReadonlyMap<string, CategoryTotal>;
  /** Each group's total over the Period. */
  groupTotals: ReadonlyMap<string, CategoryGroupTotal>;
  /** Latest Transactions of the group (or focused Category) in the Period. */
  transactions: TransactionListItem[];
  /** How many match, across all pages. */
  transactionTotal: number;
  location: CategoriesPageLocation;
  periodLabel: string;
  variant: PrototypeVariant;
  fmt: Formatter;
}

/** categoriesHref, keeping `?variant=` so links stay inside the prototype. */
export function protoHref(
  location: CategoriesPageLocation,
  variant: PrototypeVariant,
  change: { groupId?: string; categoryId?: string },
): string {
  const params = categoriesSearchParams({ period: location.period, ...change });
  params.set('variant', variant);
  return `/categories?${params.toString()}`;
}

export function chartSeries(
  group: CategoryGroup,
  totals: ReadonlyMap<string, CategoryTotal>,
): ChartSeries[] {
  return group.categories.flatMap((category, index) => {
    const total = totals.get(category.id);
    return total
      ? [
          {
            id: category.id,
            name: category.name,
            color: seriesColor(index),
            intervals: total.intervals,
          },
        ]
      : [];
  });
}

/** "2026-11" → month key of a booking date. */
export function monthKey(date: string): string {
  return date.slice(0, 7);
}

interface TransactionLineProps {
  transaction: TransactionListItem;
  fmt: Formatter;
  /** Show the Category under the description (off when the column already says it). */
  isShowingCategory?: boolean;
  dateFormat?: 'full' | 'day';
}

/** One Transaction row, denser than RecentRow, for the middle column. */
export function TransactionLine({
  transaction,
  fmt,
  isShowingCategory = true,
  dateFormat = 'full',
}: TransactionLineProps) {
  const amount = transaction.matchingSplitAmountMinor ?? transaction.amountMinor;
  return (
    <li>
      <Link
        href={`/transactions/${transaction.id}`}
        className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-sunken"
      >
        <span className="w-20 shrink-0 text-xs text-muted tabular-nums">
          {dateFormat === 'day'
            ? transaction.bookingDate.slice(8, 10)
            : fmt.date(transaction.bookingDate)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate">
            {transaction.payee?.name ?? transaction.rawDescription ?? '(no description)'}
          </span>
          <span className="block truncate text-xs text-muted">
            {isShowingCategory ? `${categoryText(transaction)} · ` : ''}
            {transaction.accountName}
          </span>
        </span>
        <span className={`shrink-0 tabular-nums ${amount > 0 ? 'text-positive' : ''}`}>
          {fmt.amount(amount, { currency: transaction.currency })}
        </span>
      </Link>
    </li>
  );
}
