// PROTOTYPE — throwaway. Variant B: group/Category tree | chart + ledger by month | breakdown.
import Link from 'next/link';
import { CATEGORY_GROUP_TYPE_LABELS } from '@/server/services/categories';
import type { TransactionListItem } from '@/server/services/transactions';
import {
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  LIST_ITEM_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { transactionCountLabel } from '@/lib/text';
import { CategoryIntervalChart } from '../category-interval-chart';
import { seriesColor } from '../stacked-bars';
import { categoryTotalText, groupsByType } from '../view';
import { chartSeries, monthKey, protoHref, TransactionLine, type VariantProps } from './shared';

export function VariantB(props: VariantProps) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)_19rem]">
      <Tree {...props} />
      <Ledger {...props} />
      <Breakdown {...props} />
    </div>
  );
}

function Tree({
  groups,
  groupTotals,
  totals,
  selected,
  focus,
  location,
  variant,
  fmt,
}: VariantProps) {
  return (
    <nav
      aria-label="Category groups and Categories"
      className="flex flex-col gap-5 lg:sticky lg:top-4"
    >
      {groupsByType(groups).map(({ type, groups: ofType }) => (
        <div key={type}>
          <h2 className={`mb-1 px-2 ${GROUP_LABEL_CLASS}`}>{CATEGORY_GROUP_TYPE_LABELS[type]}</h2>
          <ul className="flex flex-col">
            {ofType.map((group) => {
              const isOpen = group.id === selected?.id;
              return (
                <li key={group.id}>
                  <Link
                    href={protoHref(location, variant, { groupId: group.id })}
                    scroll={false}
                    className={`flex items-baseline gap-2 rounded-md px-2 py-1 text-sm ${
                      isOpen && !focus ? LIST_ITEM_CLASS.selected : LIST_ITEM_CLASS.idle
                    }`}
                  >
                    <span className="w-3 text-xs text-muted">{isOpen ? '▾' : '▸'}</span>
                    <span className={`flex-1 truncate ${isOpen ? 'font-medium' : ''}`}>
                      {group.name}
                    </span>
                    <span className="text-xs tabular-nums opacity-70">
                      {categoryTotalText(groupTotals.get(group.id)?.totalMinor ?? null, fmt)}
                    </span>
                  </Link>
                  {isOpen && (
                    <ul className="my-1 ml-4 border-l border-rule pl-2">
                      {group.categories.map((category, index) => {
                        const isFocus = category.id === focus?.id;
                        return (
                          <li key={category.id}>
                            <Link
                              href={protoHref(location, variant, {
                                groupId: group.id,
                                categoryId: isFocus ? undefined : category.id,
                              })}
                              scroll={false}
                              className={`flex items-center gap-2 rounded-md px-2 py-1 text-sm ${
                                isFocus ? LIST_ITEM_CLASS.selected : LIST_ITEM_CLASS.idle
                              }`}
                            >
                              <span
                                className="size-2 shrink-0 rounded-full"
                                style={{ backgroundColor: seriesColor(index) }}
                              />
                              <span className="flex-1 truncate">{category.name}</span>
                              <span className="text-xs tabular-nums opacity-70">
                                {categoryTotalText(
                                  totals.get(category.id)?.totalMinor ?? null,
                                  fmt,
                                )}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

const MONTH_FORMAT = new Intl.DateTimeFormat('en-CH', { month: 'long', year: 'numeric' });

function byMonth(transactions: TransactionListItem[]) {
  const months = new Map<string, TransactionListItem[]>();
  for (const transaction of transactions) {
    const key = monthKey(transaction.bookingDate);
    months.set(key, [...(months.get(key) ?? []), transaction]);
  }
  return [...months.entries()];
}

function Ledger({
  selected,
  focus,
  totals,
  groupTotals,
  transactions,
  transactionTotal,
  fmt,
}: VariantProps) {
  if (!selected) return <p className="text-sm text-muted">No Category groups yet.</p>;
  const series = chartSeries(selected, totals);
  return (
    <section aria-label="Transactions" className={`${CARD_CLASS} flex min-w-0 flex-col`}>
      <header className="border-b border-rule p-4 pb-0">
        <h2 className={SECTION_TITLE_CLASS}>
          {focus ? `${selected.name} › ${focus.name}` : selected.name}
        </h2>
        <p className="text-xs text-muted">{transactionCountLabel(transactionTotal)}</p>
        {groupTotals.get(selected.id)?.totalMinor != null && series.length > 0 && (
          <div className="-mx-4">
            <CategoryIntervalChart
              groupId={selected.id}
              groupName={selected.name}
              type={selected.type}
              series={series}
              focusId={focus?.id}
            />
          </div>
        )}
      </header>
      {transactions.length === 0 && (
        <p className="px-4 py-10 text-center text-sm text-muted">No Transactions in the Period.</p>
      )}
      {byMonth(transactions).map(([month, items]) => {
        const sum = items.reduce(
          (acc, t) => acc + (t.matchingSplitAmountMinor ?? t.amountMinor),
          0,
        );
        return (
          <div key={month}>
            <h3 className="sticky top-0 z-10 flex justify-between border-b border-rule bg-surface px-4 py-1.5 text-xs font-medium text-muted">
              <span>{MONTH_FORMAT.format(new Date(`${month}-01T12:00:00Z`))}</span>
              <span className="tabular-nums">
                {items.length} · {fmt.amount(sum, { currency: items[0]!.currency })}
              </span>
            </h3>
            <ul className="divide-y divide-rule">
              {items.map((transaction) => (
                <TransactionLine
                  key={transaction.id}
                  transaction={transaction}
                  fmt={fmt}
                  isShowingCategory={!focus}
                  dateFormat="day"
                />
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

function Breakdown({
  selected,
  focus,
  totals,
  groupTotals,
  transactions,
  periodLabel,
  fmt,
}: VariantProps) {
  if (!selected) return null;
  const groupTotal = groupTotals.get(selected.id);
  const parts = selected.categories.map((category, index) => ({
    category,
    color: seriesColor(index),
    minor: Math.abs(totals.get(category.id)?.totalMinor ?? 0),
  }));
  const whole = parts.reduce((acc, part) => acc + part.minor, 0) || 1;
  const biggest = [...transactions]
    .sort((a, b) => Math.abs(b.amountMinor) - Math.abs(a.amountMinor))
    .slice(0, 5);
  return (
    <aside aria-label="Breakdown" className="flex flex-col gap-4 lg:sticky lg:top-4">
      <div className={`${CARD_CLASS} p-4`}>
        <p className={GROUP_LABEL_CLASS}>{periodLabel}</p>
        <p className={HEADLINE_AMOUNT_CLASS}>
          {categoryTotalText(groupTotal?.totalMinor ?? null, fmt)}
        </p>
        <p className="text-xs text-muted">
          {transactionCountLabel(groupTotal?.transactionCount ?? 0)}
        </p>
        <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-sunken">
          {parts.map((part) => (
            <span
              key={part.category.id}
              title={part.category.name}
              style={{
                width: `${(part.minor / whole) * 100}%`,
                backgroundColor: part.color,
                opacity: focus && focus.id !== part.category.id ? 0.25 : 1,
              }}
            />
          ))}
        </div>
        <ol className="mt-3 flex flex-col gap-1.5">
          {[...parts]
            .sort((a, b) => b.minor - a.minor)
            .map((part) => (
              <li key={part.category.id} className="flex items-center gap-2 text-sm">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: part.color }}
                />
                <span className="flex-1 truncate">{part.category.name}</span>
                <span className="text-xs text-muted tabular-nums">
                  {Math.round((part.minor / whole) * 100)}%
                </span>
              </li>
            ))}
        </ol>
      </div>
      {biggest.length > 0 && (
        <div className={CARD_CLASS}>
          <h3 className={`px-4 pt-3 ${GROUP_LABEL_CLASS}`}>Biggest (of those shown)</h3>
          <ul className="divide-y divide-rule">
            {biggest.map((transaction) => (
              <TransactionLine key={transaction.id} transaction={transaction} fmt={fmt} />
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
