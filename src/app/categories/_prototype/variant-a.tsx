// PROTOTYPE — throwaway. Variant A: groups | Transactions | group panel (chart + Categories).
import Link from 'next/link';
import { CATEGORY_GROUP_TYPE_LABELS } from '@/server/services/categories';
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
import { CategoryIntervalChart } from '../category-interval-chart';
import { categoryTransactionsHref, groupTransactionsHref } from '../category-links';
import { seriesColor } from '../stacked-bars';
import { TypeBadge } from '../styles';
import { categoryTotalText, groupsByType } from '../view';
import { chartSeries, protoHref, TransactionLine, type VariantProps } from './shared';

export function VariantA(props: VariantProps) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[15rem_minmax(0,1fr)_22rem]">
      <GroupsColumn {...props} />
      <TransactionsColumn {...props} />
      <GroupPanel {...props} />
    </div>
  );
}

function GroupsColumn({ groups, groupTotals, selected, location, variant, fmt }: VariantProps) {
  return (
    <nav
      aria-label="Category groups"
      className={`${CARD_CLASS} flex flex-col gap-4 p-3 lg:sticky lg:top-4`}
    >
      {groupsByType(groups).map(({ type, groups: ofType }) => (
        <div key={type} className="flex flex-col gap-1">
          <h2 className={`px-2 ${GROUP_LABEL_CLASS}`}>{CATEGORY_GROUP_TYPE_LABELS[type]}</h2>
          <ul className="flex flex-col gap-0.5">
            {ofType.map((group) => {
              const isActive = group.id === selected?.id;
              return (
                <li key={group.id}>
                  <Link
                    href={protoHref(location, variant, { groupId: group.id })}
                    scroll={false}
                    className={`flex items-baseline justify-between gap-2 rounded-lg px-2 py-1.5 text-sm ${
                      isActive ? LIST_ITEM_CLASS.selected : LIST_ITEM_CLASS.idle
                    }`}
                  >
                    <span className="truncate">{group.name}</span>
                    <span
                      className={`shrink-0 text-xs tabular-nums ${
                        isActive ? LIST_ITEM_QUIET_CLASS.selected : LIST_ITEM_QUIET_CLASS.idle
                      }`}
                    >
                      {categoryTotalText(groupTotals.get(group.id)?.totalMinor ?? null, fmt)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function TransactionsColumn({
  selected,
  focus,
  transactions,
  transactionTotal,
  location,
  variant,
  periodLabel,
  fmt,
}: VariantProps) {
  if (!selected) return <p className="text-sm text-muted">No Category groups yet.</p>;
  return (
    <section aria-label="Transactions" className={`${CARD_CLASS} flex min-w-0 flex-col`}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-rule p-4">
        <div>
          <h2 className={SECTION_TITLE_CLASS}>Transactions</h2>
          <p className="text-xs text-muted">
            {transactionCountLabel(transactionTotal)} · {periodLabel}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={FILTER_CHIP_CLASS}>{selected.name}</span>
          {focus && (
            <Link
              href={protoHref(location, variant, { groupId: selected.id })}
              scroll={false}
              className={FILTER_CHIP_CLASS}
            >
              {focus.name} ×
            </Link>
          )}
        </div>
      </header>
      {transactions.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted">No Transactions in the Period.</p>
      ) : (
        <ul className="divide-y divide-rule">
          {transactions.map((transaction) => (
            <TransactionLine
              key={transaction.id}
              transaction={transaction}
              fmt={fmt}
              isShowingCategory={!focus}
            />
          ))}
        </ul>
      )}
      {transactionTotal > transactions.length && (
        <Link
          href={focus ? categoryTransactionsHref(focus.id) : groupTransactionsHref(selected.id)}
          className="border-t border-rule px-4 py-3 text-sm font-medium text-ink-soft hover:bg-sunken"
        >
          All {transactionCountLabel(transactionTotal)} →
        </Link>
      )}
    </section>
  );
}

function GroupPanel({
  selected,
  focus,
  totals,
  groupTotals,
  location,
  variant,
  periodLabel,
  fmt,
}: VariantProps) {
  if (!selected) return null;
  const groupTotal = groupTotals.get(selected.id);
  const shown = focus ? totals.get(focus.id) : groupTotal;
  const series = chartSeries(selected, totals);
  const max = Math.max(
    1,
    ...selected.categories.map((c) => Math.abs(totals.get(c.id)?.totalMinor ?? 0)),
  );
  return (
    <aside
      aria-label={`Group ${selected.name}`}
      className={`${CARD_CLASS} flex flex-col lg:sticky lg:top-4`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-rule p-4">
        <h2 className={`${SECTION_TITLE_CLASS} truncate`}>{selected.name}</h2>
        <TypeBadge type={selected.type} />
      </div>
      <div className="px-4 pt-3">
        <p className={GROUP_LABEL_CLASS}>{focus ? focus.name : 'Whole group'}</p>
        <p className={HEADLINE_AMOUNT_CLASS}>{categoryTotalText(shown?.totalMinor ?? null, fmt)}</p>
        <p className="text-xs text-muted">{periodLabel}</p>
      </div>
      {groupTotal?.totalMinor != null && series.length > 0 && (
        <CategoryIntervalChart
          groupId={selected.id}
          groupName={selected.name}
          type={selected.type}
          series={series}
          focusId={focus?.id}
        />
      )}
      <ul className="divide-y divide-rule border-t border-rule">
        {selected.categories.map((category, index) => {
          const total = totals.get(category.id)?.totalMinor ?? null;
          const isFocus = category.id === focus?.id;
          return (
            <li key={category.id}>
              <Link
                href={protoHref(location, variant, {
                  groupId: selected.id,
                  categoryId: isFocus ? undefined : category.id,
                })}
                scroll={false}
                className={`flex flex-col gap-1 px-4 py-2 text-sm ${
                  isFocus ? 'bg-sunken' : 'hover:bg-sunken'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: seriesColor(index) }}
                  />
                  <span className={`flex-1 truncate ${isFocus ? 'font-medium' : ''}`}>
                    {category.name}
                  </span>
                  <span className="text-xs text-muted tabular-nums">
                    {categoryTotalText(total, fmt)}
                  </span>
                </span>
                <span className="ml-4.5 h-1 rounded-full bg-sunken">
                  <span
                    className="block h-1 rounded-full"
                    style={{
                      width: `${(Math.abs(total ?? 0) / max) * 100}%`,
                      backgroundColor: seriesColor(index),
                    }}
                  />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
