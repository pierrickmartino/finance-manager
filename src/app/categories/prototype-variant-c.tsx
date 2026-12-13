/**
 * PROTOTYPE (throwaway) variant C, "Heatmap ledger": every Category as a row and every Interval as a
 * column, each cell shaded by how much went through it (scaled within its type), group subtotals as
 * band rows, the Period total at the end. Clicking a row (or a group band) opens a focus strip
 * under the matrix: large bars over the Period beside its latest Transactions.
 */
import Link from 'next/link';
import { Fragment } from 'react';
import { CARD_CLASS, GROUP_LABEL_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { CATEGORY_GROUP_TYPE_LABELS } from '@/server/services/categories';
import type { ProtoInterval, ProtoSeries } from './prototype-data';
import { protoHref } from './prototype-location';
import {
  StackedBars,
  TransactionRows,
  categoryTransactionsHref,
  chf,
  compact,
} from './prototype-shared';
import type { VariantProps } from './prototype-variant-a';
import { TypeDot } from './styles';
import { TYPE_ORDER } from './view';

const shade = (value: number, max: number): string => {
  if (value <= 0 || max <= 0) return 'transparent';
  const share = Math.sqrt(value / max); // sqrt so small spends still show
  return `color-mix(in oklch, var(--color-accent) ${Math.round(8 + share * 72)}%, transparent)`;
};

export function VariantC({
  data,
  selected,
  location,
  periodLabel,
  recent,
  fmt,
  periodControl,
}: VariantProps) {
  const focus = selected?.categories.find((category) => category.id === location.category);
  const shown: ProtoSeries | undefined = focus ?? selected;
  const first = data.intervals[0];
  const last = data.intervals.at(-1);
  const dates = first && last ? { from: first.from, to: last.to } : undefined;
  const cols = `minmax(12rem,1.4fr) repeat(${data.intervals.length}, minmax(2.75rem,1fr)) 8.5rem`;

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl tracking-tight">Categories</h1>
        {periodControl}
      </header>

      <div className={`${CARD_CLASS} overflow-x-auto`}>
        <div
          className="text-sm"
          style={{
            display: 'grid',
            gridTemplateColumns: cols,
            gridAutoRows: '2rem',
            minWidth: `${12 + data.intervals.length * 2.75 + 8.5}rem`,
          }}
        >
          <div className={`sticky left-0 bg-surface px-4 py-2 ${GROUP_LABEL_CLASS}`}>
            {periodLabel}
          </div>
          {data.intervals.map((interval) => (
            <HeaderCell key={interval.key} interval={interval} />
          ))}
          <div className={`px-4 py-2 text-right ${GROUP_LABEL_CLASS}`}>Total</div>

          {TYPE_ORDER.map((type) => {
            const groups = data.groups.filter((group) => group.type === type);
            if (groups.length === 0) return null;
            const max = Math.max(
              1,
              ...groups.flatMap((group) => group.categories.flatMap((c) => c.values)),
            );
            return (
              <Fragment key={type}>
                <div
                  className={`col-span-full flex items-center gap-2 border-t border-rule-strong px-4 pt-4 pb-1 ${GROUP_LABEL_CLASS}`}
                >
                  <TypeDot type={type} />
                  {CATEGORY_GROUP_TYPE_LABELS[type]}
                </div>
                {groups.map((group) => (
                  <Fragment key={group.id}>
                    <MatrixRow
                      series={group}
                      href={protoHref({ ...location, group: group.id, category: undefined })}
                      isActive={group.id === location.group && !location.category}
                      isBand
                      fmt={fmt}
                    />
                    {group.categories.map((category) => (
                      <MatrixRow
                        key={category.id}
                        series={category}
                        max={max}
                        href={protoHref({ ...location, group: group.id, category: category.id })}
                        isActive={category.id === location.category}
                        fmt={fmt}
                      />
                    ))}
                  </Fragment>
                ))}
              </Fragment>
            );
          })}
        </div>
      </div>

      {shown && selected && (
        <div className={`${CARD_CLASS} grid gap-0 lg:grid-cols-[3fr_2fr]`}>
          <div className="flex flex-col gap-3 p-4">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <p className={GROUP_LABEL_CLASS}>{focus ? selected.name : 'Group'}</p>
                <h2 className={SECTION_TITLE_CLASS}>{shown.name}</h2>
              </div>
              <div className="text-right">
                <p className="font-display text-2xl tabular-nums">{chf(fmt, shown.total)}</p>
                <p className="text-xs text-muted">
                  {shown.transactionCount} Transactions · {periodLabel}
                </p>
              </div>
            </div>
            <StackedBars
              intervals={data.intervals}
              series={focus ? [focus] : selected.categories}
              fmt={fmt}
              height="h-48"
              hrefFor={
                focus
                  ? (interval) =>
                      categoryTransactionsHref(focus.id, { from: interval.from, to: interval.to })
                  : undefined
              }
            />
          </div>
          <div className="flex flex-col border-t border-rule lg:border-t-0 lg:border-l">
            <h3 className={`px-4 pt-4 pb-1 ${GROUP_LABEL_CLASS}`}>Latest Transactions</h3>
            <TransactionRows transactions={recent} fmt={fmt} dense />
            {focus && (
              <Link
                href={categoryTransactionsHref(focus.id, dates)}
                className="mt-auto border-t border-rule px-4 py-3 text-sm font-medium text-ink-soft hover:bg-paper"
              >
                All {focus.transactionCount} →
              </Link>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function HeaderCell({ interval }: { interval: ProtoInterval }) {
  return (
    <div
      className={`px-1 py-2 text-center text-[11px] text-muted ${interval.isPartial ? 'italic' : ''}`}
      title={interval.isPartial ? 'Partial' : undefined}
    >
      {interval.label}
    </div>
  );
}

function MatrixRow({
  series,
  max = 0,
  href,
  isActive,
  isBand = false,
  fmt,
}: {
  series: ProtoSeries;
  max?: number;
  href: string;
  isActive: boolean;
  isBand?: boolean;
  fmt: Parameters<typeof chf>[0];
}) {
  const ring = isActive ? 'bg-sunken ring-1 ring-accent ring-inset' : '';
  return (
    <>
      <Link
        href={href}
        scroll={false}
        className={`sticky left-0 flex items-center truncate bg-surface px-4 hover:underline ${
          isBand ? 'border-t border-rule font-medium' : 'pl-8 text-ink-soft'
        } ${ring}`}
      >
        {series.name}
      </Link>
      {series.values.map((value, i) => (
        <Link
          key={i}
          href={href}
          scroll={false}
          title={`${series.name}: ${chf(fmt, value)}`}
          className={`m-px flex items-center justify-center rounded-sm text-[11px] tabular-nums ${
            isBand ? 'border-t border-rule font-medium text-ink' : 'text-ink'
          } ${ring}`}
          style={{ background: isBand ? undefined : shade(value, max) }}
        >
          {value === 0 ? <span className="text-muted">·</span> : compact(value)}
        </Link>
      ))}
      <span
        className={`flex items-center justify-end px-4 whitespace-nowrap tabular-nums ${isBand ? 'border-t border-rule font-medium' : ''} ${ring}`}
      >
        {chf(fmt, series.total)}
      </span>
    </>
  );
}
