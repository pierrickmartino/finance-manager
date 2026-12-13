/**
 * PROTOTYPE (throwaway) variant A, "Payees twin": master / detail as today, the master list now
 * reading each group's spend in the Period with a sparkline; the detail pane leads with the
 * group's stacked bars by Category, a Category breakdown that filters the chart and the
 * Transactions, then the latest Transactions. Management sits behind "Manage".
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  LIST_ITEM_CLASS,
  LIST_ITEM_QUIET_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { CATEGORY_GROUP_TYPE_LABELS } from '@/server/services/categories';
import type { TransactionListItem } from '@/server/services/transactions';
import type { ProtoData, ProtoGroupSeries } from './prototype-data';
import { protoHref, type ProtoLocation } from './prototype-location';
import {
  Sparkline,
  StackedBars,
  TransactionRows,
  categoryTransactionsHref,
  chf,
  compact,
  seriesColor,
} from './prototype-shared';
import { TypeBadge, TypeDot } from './styles';
import { TYPE_ORDER } from './view';

export interface VariantProps {
  data: ProtoData;
  selected: ProtoGroupSeries | undefined;
  location: ProtoLocation;
  periodLabel: string;
  recent: TransactionListItem[];
  fmt: Formatter;
  /** The existing group editor, for the selected group. */
  manage: ReactNode;
  periodControl: ReactNode;
}

export function VariantA({
  data,
  selected,
  location,
  periodLabel,
  recent,
  fmt,
  manage,
  periodControl,
}: VariantProps) {
  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl tracking-tight">Categories</h1>
        {periodControl}
      </header>
      <div className="grid items-start gap-6 md:grid-cols-[18rem_1fr] lg:grid-cols-[20rem_1fr]">
        <GroupNav data={data} location={location} />
        {selected ? (
          <Detail
            group={selected}
            data={data}
            location={location}
            periodLabel={periodLabel}
            recent={recent}
            fmt={fmt}
            manage={manage}
          />
        ) : (
          <p className="text-sm text-muted">No Category groups yet.</p>
        )}
      </div>
    </section>
  );
}

function GroupNav({ data, location }: { data: ProtoData; location: ProtoLocation }) {
  return (
    <nav aria-label="Category groups" className={`${CARD_CLASS} flex flex-col gap-4 p-3`}>
      {TYPE_ORDER.map((type) => {
        const groups = data.groups.filter((group) => group.type === type);
        if (groups.length === 0) return null;
        return (
          <div key={type} className="flex flex-col gap-1">
            <h2 className={`flex items-center gap-2 px-2 ${GROUP_LABEL_CLASS}`}>
              <TypeDot type={type} />
              {CATEGORY_GROUP_TYPE_LABELS[type]}
            </h2>
            {groups.map((group) => {
              const isActive = group.id === location.group;
              const tone = isActive ? LIST_ITEM_CLASS.selected : LIST_ITEM_CLASS.idle;
              const quiet = isActive ? LIST_ITEM_QUIET_CLASS.selected : LIST_ITEM_QUIET_CLASS.idle;
              return (
                <Link
                  key={group.id}
                  href={protoHref({ ...location, group: group.id, category: undefined })}
                  scroll={false}
                  className={`grid grid-cols-[1fr_auto_auto] items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${tone}`}
                >
                  <span className="truncate">{group.name}</span>
                  <Sparkline values={group.values} className={`h-5 w-14 ${quiet}`} />
                  <span
                    className={`w-24 text-right text-xs whitespace-nowrap tabular-nums ${quiet}`}
                  >
                    {group.total === 0 ? '—' : compact(group.total)}
                  </span>
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

function Detail({
  group,
  data,
  location,
  periodLabel,
  recent,
  fmt,
  manage,
}: {
  group: ProtoGroupSeries;
  data: ProtoData;
  location: ProtoLocation;
  periodLabel: string;
  recent: TransactionListItem[];
  fmt: Formatter;
  manage: ReactNode;
}) {
  const focus = group.categories.find((category) => category.id === location.category);
  const shown = focus ?? group;
  const average = Math.round(shown.total / Math.max(1, data.intervals.length));
  const max = Math.max(1, ...group.categories.map((category) => Math.abs(category.total)));
  const first = data.intervals[0];
  const last = data.intervals.at(-1);
  const dates = first && last ? { from: first.from, to: last.to } : undefined;
  return (
    <section className={`${CARD_CLASS} flex min-w-0 flex-col`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule p-4">
        <div className="flex items-center gap-3">
          <h2 className={SECTION_TITLE_CLASS}>{group.name}</h2>
          <TypeBadge type={group.type} />
          {focus && (
            <Link
              href={protoHref({ ...location, category: undefined })}
              scroll={false}
              className="rounded-full bg-sunken px-2 py-0.5 text-xs"
            >
              {focus.name} ✕
            </Link>
          )}
        </div>
        <details className="relative">
          <summary className="cursor-pointer text-sm text-muted hover:text-ink">Manage</summary>
          <div className="absolute right-0 z-10 mt-2 w-[36rem] max-w-[90vw]">{manage}</div>
        </details>
      </div>

      <p className="px-4 pt-3 text-sm text-muted">
        <span className="font-display text-2xl text-ink tabular-nums">{chf(fmt, shown.total)}</span>
        {' · '}
        {shown.transactionCount} Transactions · {periodLabel} · avg {chf(fmt, average)} /{' '}
        {data.intervals.length > 0 ? 'Interval' : '—'}
      </p>
      <div className="px-4 pt-3 pb-2">
        <StackedBars
          intervals={data.intervals}
          series={group.categories}
          focus={focus?.id}
          fmt={fmt}
        />
      </div>

      <h3 className={`px-4 pt-3 ${GROUP_LABEL_CLASS}`}>By Category</h3>
      <ul className="px-2 pb-2">
        {group.categories.map((category, i) => {
          const isFocus = category.id === focus?.id;
          return (
            <li key={category.id}>
              <Link
                href={protoHref({ ...location, category: isFocus ? undefined : category.id })}
                scroll={false}
                className={`grid grid-cols-[0.75rem_1fr_5rem_6rem] items-center gap-3 rounded-lg px-2 py-1.5 text-sm ${
                  isFocus ? 'bg-sunken' : 'hover:bg-sunken'
                }`}
              >
                <span className="size-2.5 rounded-sm" style={{ background: seriesColor(i) }} />
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="truncate">{category.name}</span>
                  <span className="h-1 rounded-full bg-sunken">
                    <span
                      className="block h-1 rounded-full"
                      style={{
                        width: `${(Math.abs(category.total) / max) * 100}%`,
                        background: seriesColor(i),
                      }}
                    />
                  </span>
                </span>
                <Sparkline values={category.values} color={seriesColor(i)} className="h-5 w-20" />
                <span className="text-right tabular-nums">{chf(fmt, category.total)}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      <h3 className={`border-t border-rule px-4 pt-3 ${GROUP_LABEL_CLASS}`}>
        Recent Transactions{focus ? ` · ${focus.name}` : ''}
      </h3>
      <TransactionRows transactions={recent} fmt={fmt} />
      {focus && (
        <Link
          href={categoryTransactionsHref(focus.id, dates)}
          className="border-t border-rule px-4 py-3 text-sm font-medium text-ink-soft hover:bg-paper"
        >
          All {focus.transactionCount} in the Period →
        </Link>
      )}
    </section>
  );
}
