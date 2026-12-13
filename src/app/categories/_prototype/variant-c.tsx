// PROTOTYPE — throwaway. Variant C: one group's Categories | dense Transaction table | inspector.
import Link from 'next/link';
import { CATEGORY_GROUP_TYPE_LABELS } from '@/server/services/categories';
import type { TransactionListItem } from '@/server/services/transactions';
import {
  CARD_CLASS,
  FILTER_CHIP_CLASS,
  GROUP_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  LIST_ITEM_CLASS,
  LIST_ITEM_QUIET_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { transactionCountLabel } from '@/lib/text';
import { categoryText } from '@/app/transactions/transaction-display';
import { PayeeSparklineMark } from '@/app/payees/payee-sparkline-mark';
import { CategoryIntervalChart } from '../category-interval-chart';
import { categoryTransactionsHref, groupTransactionsHref } from '../category-links';
import { seriesColor } from '../stacked-bars';
import { TypeBadge } from '../styles';
import { categoryTotalText, groupsByType, sparklineIntervals } from '../view';
import { chartSeries, protoHref, type VariantProps } from './shared';

export function VariantC(props: VariantProps) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)_20rem]">
      <CategoryColumn {...props} />
      <TransactionTable {...props} />
      <Inspector {...props} />
    </div>
  );
}

function CategoryColumn({
  groups,
  selected,
  focus,
  totals,
  groupTotals,
  location,
  variant,
  fmt,
}: VariantProps) {
  if (!selected) return null;
  const groupTotal = groupTotals.get(selected.id);
  const rows = [
    { id: undefined, name: `All of ${selected.name}`, total: groupTotal, color: undefined },
    ...selected.categories.map((category, index) => ({
      id: category.id,
      name: category.name,
      total: totals.get(category.id),
      color: seriesColor(index),
    })),
  ];
  return (
    <nav aria-label="Categories" className={`${CARD_CLASS} flex flex-col lg:sticky lg:top-4`}>
      <details className="group border-b border-rule">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-3 hover:bg-sunken">
          <span>
            <span className={`block ${GROUP_LABEL_CLASS}`}>Group</span>
            <span className="font-medium">{selected.name}</span>
          </span>
          <span className="text-muted group-open:rotate-180">▾</span>
        </summary>
        <div className="flex flex-col gap-3 px-2 pb-3">
          {groupsByType(groups).map(({ type, groups: ofType }) => (
            <div key={type}>
              <p className={`px-2 ${GROUP_LABEL_CLASS}`}>{CATEGORY_GROUP_TYPE_LABELS[type]}</p>
              {ofType.map((group) => (
                <Link
                  key={group.id}
                  href={protoHref(location, variant, { groupId: group.id })}
                  scroll={false}
                  className={`block rounded-md px-2 py-1 text-sm ${
                    group.id === selected.id ? LIST_ITEM_CLASS.selected : LIST_ITEM_CLASS.idle
                  }`}
                >
                  {group.name}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </details>
      <ul className="flex flex-col gap-0.5 p-2">
        {rows.map((row) => {
          const isActive = row.id === focus?.id;
          return (
            <li key={row.id ?? 'all'}>
              <Link
                href={protoHref(location, variant, { groupId: selected.id, categoryId: row.id })}
                scroll={false}
                className={`flex flex-col gap-1 rounded-lg px-2 py-1.5 text-sm ${
                  isActive ? LIST_ITEM_CLASS.selected : LIST_ITEM_CLASS.idle
                }`}
              >
                <span className="flex items-center gap-2">
                  {row.color && (
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: row.color }}
                    />
                  )}
                  <span className={`flex-1 truncate ${row.id ? '' : 'font-medium'}`}>
                    {row.name}
                  </span>
                  <span
                    className={`text-xs tabular-nums ${
                      isActive ? LIST_ITEM_QUIET_CLASS.selected : LIST_ITEM_QUIET_CLASS.idle
                    }`}
                  >
                    {categoryTotalText(row.total?.totalMinor ?? null, fmt)}
                  </span>
                </span>
                {row.total && row.total.totalMinor !== null && (
                  <PayeeSparklineMark
                    intervals={sparklineIntervals(selected.type, row.total.intervals)}
                    isActive={isActive}
                  />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function TransactionTable({
  selected,
  focus,
  transactions,
  transactionTotal,
  location,
  variant,
  fmt,
}: VariantProps) {
  if (!selected) return <p className="text-sm text-muted">No Category groups yet.</p>;
  return (
    <section aria-label="Transactions" className={`${CARD_CLASS} min-w-0 overflow-x-auto`}>
      <div className="flex flex-wrap items-center gap-2 border-b border-rule p-3">
        <h2 className={`${SECTION_TITLE_CLASS} mr-auto`}>
          {transactionCountLabel(transactionTotal)}
        </h2>
        {selected.categories.slice(0, 8).map((category) => (
          <Link
            key={category.id}
            href={protoHref(location, variant, {
              groupId: selected.id,
              categoryId: category.id === focus?.id ? undefined : category.id,
            })}
            scroll={false}
            className={
              category.id === focus?.id
                ? FILTER_CHIP_CLASS
                : 'rounded-full px-2.5 py-0.5 text-xs text-muted ring-1 ring-rule hover:text-ink'
            }
          >
            {category.name}
            {category.id === focus?.id ? ' ×' : ''}
          </Link>
        ))}
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted">
          <tr className="border-b border-rule">
            <th className="px-3 py-2 font-normal">Date</th>
            <th className="px-3 py-2 font-normal">Description</th>
            {!focus && <th className="px-3 py-2 font-normal">Category</th>}
            <th className="px-3 py-2 font-normal">Account</th>
            <th className="px-3 py-2 text-right font-normal">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {transactions.map((transaction) => (
            <Row key={transaction.id} transaction={transaction} isFocus={!!focus} fmt={fmt} />
          ))}
        </tbody>
      </table>
      {transactions.length === 0 && (
        <p className="px-4 py-10 text-center text-sm text-muted">No Transactions in the Period.</p>
      )}
    </section>
  );
}

function Row({
  transaction,
  isFocus,
  fmt,
}: {
  transaction: TransactionListItem;
  isFocus: boolean;
  fmt: VariantProps['fmt'];
}) {
  const amount = transaction.matchingSplitAmountMinor ?? transaction.amountMinor;
  return (
    <tr className="hover:bg-sunken">
      <td className="px-3 py-1.5 whitespace-nowrap text-muted tabular-nums">
        {fmt.date(transaction.bookingDate)}
      </td>
      <td className="max-w-0 truncate px-3 py-1.5">
        <Link href={`/transactions/${transaction.id}`} className="hover:underline">
          {transaction.payee?.name ?? (transaction.rawDescription || '(no description)')}
        </Link>
      </td>
      {!isFocus && (
        <td className="px-3 py-1.5 whitespace-nowrap text-muted">{categoryText(transaction)}</td>
      )}
      <td className="px-3 py-1.5 whitespace-nowrap text-muted">{transaction.accountName}</td>
      <td
        className={`px-3 py-1.5 text-right whitespace-nowrap tabular-nums ${
          amount > 0 ? 'text-positive' : ''
        }`}
      >
        {fmt.amount(amount, { currency: transaction.currency })}
      </td>
    </tr>
  );
}

function Inspector({
  selected,
  focus,
  totals,
  groupTotals,
  transactions,
  periodLabel,
  fmt,
}: VariantProps) {
  if (!selected) return null;
  const shown = focus ? totals.get(focus.id) : groupTotals.get(selected.id);
  const series = chartSeries(selected, totals);
  const payees = new Map<string, { name: string; minor: number; count: number }>();
  for (const t of transactions) {
    const name = t.payee?.name ?? '(no Payee)';
    const prev = payees.get(name) ?? { name, minor: 0, count: 0 };
    payees.set(name, {
      name,
      minor: prev.minor + (t.matchingSplitAmountMinor ?? t.amountMinor),
      count: prev.count + 1,
    });
  }
  const topPayees = [...payees.values()]
    .sort((a, b) => Math.abs(b.minor) - Math.abs(a.minor))
    .slice(0, 5);
  const currency = transactions[0]?.currency;
  return (
    <aside aria-label="Inspector" className={`${CARD_CLASS} flex flex-col lg:sticky lg:top-4`}>
      <div className="flex items-start justify-between gap-2 p-4 pb-2">
        <div className="min-w-0">
          <p className={GROUP_LABEL_CLASS}>{focus ? `Category in ${selected.name}` : 'Group'}</p>
          <h2 className={`${SECTION_TITLE_CLASS} truncate`}>{focus?.name ?? selected.name}</h2>
        </div>
        <TypeBadge type={selected.type} />
      </div>
      <div className="px-4">
        <p className={HEADLINE_AMOUNT_CLASS}>{categoryTotalText(shown?.totalMinor ?? null, fmt)}</p>
        <p className="text-xs text-muted">
          {transactionCountLabel(shown?.transactionCount ?? 0)} · {periodLabel}
        </p>
      </div>
      {groupTotals.get(selected.id)?.totalMinor != null && series.length > 0 && (
        <CategoryIntervalChart
          groupId={selected.id}
          groupName={selected.name}
          type={selected.type}
          series={series}
          focusId={focus?.id}
        />
      )}
      {topPayees.length > 0 && (
        <>
          <h3 className={`border-t border-rule px-4 pt-3 ${GROUP_LABEL_CLASS}`}>
            Top Payees (of those shown)
          </h3>
          <ul className="flex flex-col gap-1 px-4 py-2">
            {topPayees.map((payee) => (
              <li key={payee.name} className="flex items-center gap-2 text-sm">
                <span className="flex-1 truncate">{payee.name}</span>
                <span className="text-xs text-muted">{payee.count}×</span>
                <span className="tabular-nums">
                  {fmt.amount(payee.minor, currency ? { currency } : undefined)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <Link
        href={focus ? categoryTransactionsHref(focus.id) : groupTransactionsHref(selected.id)}
        className="border-t border-rule px-4 py-3 text-sm font-medium text-ink-soft hover:bg-sunken"
      >
        Open in Transactions →
      </Link>
    </aside>
  );
}
