/**
 * PROTOTYPE (throwaway) variant B, "Trend first": no master list. A full-width line chart of one
 * type's groups over the Period leads; under it a ranked table of groups and their Categories
 * (sparkline, latest Interval, change against the Period's average, total); picking a row opens a
 * sticky preview on the right with its bars and latest Transactions.
 */
import Link from 'next/link';
import { CARD_CLASS, GROUP_LABEL_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { CATEGORY_GROUP_TYPE_LABELS, type CategoryGroupType } from '@/server/services/categories';
import type { ProtoData, ProtoSeries } from './prototype-data';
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
import type { VariantProps } from './prototype-variant-a';
import { TYPE_ORDER } from './view';

export function VariantB({
  data,
  selected,
  location,
  periodLabel,
  recent,
  fmt,
  periodControl,
}: VariantProps) {
  const type: CategoryGroupType = location.type ?? selected?.type ?? 'expense';
  const groups = data.groups
    .filter((group) => group.type === type)
    .sort((a, b) => b.total - a.total);
  const focus = selected?.categories.find((category) => category.id === location.category);
  const shown: ProtoSeries | undefined = focus ?? selected;
  const first = data.intervals[0];
  const last = data.intervals.at(-1);
  const dates = first && last ? { from: first.from, to: last.to } : undefined;

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <h1 className="font-display text-2xl tracking-tight">Categories</h1>
          <nav className="flex gap-1 rounded-full bg-sunken p-1 text-sm">
            {TYPE_ORDER.map((t) => (
              <Link
                key={t}
                href={protoHref({ ...location, type: t, group: undefined, category: undefined })}
                scroll={false}
                className={`rounded-full px-3 py-1 ${t === type ? 'bg-ink text-on-ink' : 'text-muted hover:text-ink'}`}
              >
                {CATEGORY_GROUP_TYPE_LABELS[t]}
              </Link>
            ))}
          </nav>
        </div>
        {periodControl}
      </header>

      <div className={`${CARD_CLASS} p-4`}>
        <div className="flex items-baseline justify-between">
          <h2 className={SECTION_TITLE_CLASS}>
            {CATEGORY_GROUP_TYPE_LABELS[type]} by group · {periodLabel}
          </h2>
          <span className="font-display text-xl tabular-nums">
            {chf(
              fmt,
              groups.reduce((sum, group) => sum + group.total, 0),
            )}
          </span>
        </div>
        <TrendLines data={data} series={groups} highlight={selected?.id} location={location} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_24rem]">
        <table className={`${CARD_CLASS} w-full border-separate border-spacing-0 text-sm`}>
          <thead>
            <tr className={GROUP_LABEL_CLASS}>
              <th className="px-4 py-2 text-left font-medium">Group / Category</th>
              <th className="px-2 py-2 text-left font-medium">Trend</th>
              <th className="px-2 py-2 text-right font-medium">{last?.label ?? 'Latest'}</th>
              <th className="px-2 py-2 text-right font-medium">vs avg</th>
              <th className="px-4 py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group, gi) => (
              <GroupRows
                key={group.id}
                group={group}
                color={seriesColor(gi)}
                location={location}
                fmt={fmt}
              />
            ))}
          </tbody>
        </table>

        <aside className={`${CARD_CLASS} sticky top-4 flex flex-col`}>
          {shown && selected ? (
            <>
              <div className="border-b border-rule p-4">
                <p className={GROUP_LABEL_CLASS}>{focus ? selected.name : 'Group'}</p>
                <h2 className={SECTION_TITLE_CLASS}>{shown.name}</h2>
                <p className="font-display text-2xl tabular-nums">{chf(fmt, shown.total)}</p>
                <p className="text-xs text-muted">
                  {shown.transactionCount} Transactions · {periodLabel}
                </p>
              </div>
              <div className="p-4">
                <StackedBars
                  intervals={data.intervals}
                  series={focus ? [focus] : selected.categories}
                  fmt={fmt}
                  height="h-24"
                />
              </div>
              <h3 className={`px-4 ${GROUP_LABEL_CLASS}`}>Latest Transactions</h3>
              <TransactionRows transactions={recent} fmt={fmt} dense />
              {focus && (
                <Link
                  href={categoryTransactionsHref(focus.id, dates)}
                  className="border-t border-rule px-4 py-3 text-sm font-medium text-ink-soft hover:bg-paper"
                >
                  All {focus.transactionCount} →
                </Link>
              )}
            </>
          ) : (
            <p className="p-6 text-center text-sm text-muted">
              Pick a group or Category to preview its Transactions.
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}

function GroupRows({
  group,
  color,
  location,
  fmt,
}: {
  group: ProtoData['groups'][number];
  color: string;
  location: ProtoLocation;
  fmt: Parameters<typeof chf>[0];
}) {
  const isOpen = group.id === location.group;
  return (
    <>
      <Row
        series={group}
        color={color}
        href={protoHref({ ...location, group: group.id, category: undefined })}
        isActive={isOpen && !location.category}
        isGroup
        fmt={fmt}
      />
      {isOpen &&
        group.categories
          .toSorted((a, b) => b.total - a.total)
          .map((category) => (
            <Row
              key={category.id}
              series={category}
              color={color}
              href={protoHref({ ...location, group: group.id, category: category.id })}
              isActive={category.id === location.category}
              fmt={fmt}
            />
          ))}
    </>
  );
}

function Row({
  series,
  color,
  href,
  isActive,
  isGroup = false,
  fmt,
}: {
  series: ProtoSeries;
  color: string;
  href: string;
  isActive: boolean;
  isGroup?: boolean;
  fmt: Parameters<typeof chf>[0];
}) {
  const latest = series.values.at(-1) ?? 0;
  const average = series.total / Math.max(1, series.values.length);
  const change = average === 0 ? 0 : (latest - average) / Math.abs(average);
  const cell = `border-t border-rule py-2 ${isActive ? 'bg-sunken' : ''}`;
  return (
    <tr className="group/row hover:bg-sunken/60">
      <td className={`${cell} px-4`}>
        <Link
          href={href}
          scroll={false}
          className={`flex items-center gap-2 ${isGroup ? 'font-medium' : 'pl-5 text-ink-soft'}`}
        >
          {isGroup && <span className="size-2.5 rounded-sm" style={{ background: color }} />}
          {series.name}
        </Link>
      </td>
      <td className={`${cell} px-2`}>
        <Sparkline values={series.values} color={color} className="h-5 w-24" />
      </td>
      <td className={`${cell} px-2 text-right tabular-nums`}>{compact(latest)}</td>
      <td
        className={`${cell} px-2 text-right text-xs tabular-nums ${change > 0.15 ? 'text-negative' : change < -0.15 ? 'text-positive' : 'text-muted'}`}
      >
        {average === 0 ? '—' : `${change > 0 ? '+' : ''}${Math.round(change * 100)}%`}
      </td>
      <td className={`${cell} px-4 text-right tabular-nums`}>{chf(fmt, series.total)}</td>
    </tr>
  );
}

/** One line per group over the Intervals, the highlighted one thick, the others thin. */
function TrendLines({
  data,
  series,
  highlight,
  location,
}: {
  data: ProtoData;
  series: ProtoSeries[];
  highlight?: string;
  location: ProtoLocation;
}) {
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const n = data.intervals.length;
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50);
  const y = (value: number) => 95 - (Math.max(0, value) / max) * 90;
  const labelEvery = n > 12 ? 3 : n > 8 ? 2 : 1;
  return (
    <figure className="mt-3 flex flex-col gap-2">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-56 w-full">
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={0}
            x2={100}
            y1={y(max * f)}
            y2={y(max * f)}
            stroke="var(--color-rule)"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <line
          x1={0}
          x2={100}
          y1={95}
          y2={95}
          stroke="var(--color-rule-strong)"
          vectorEffect="non-scaling-stroke"
        />
        {series.map((s, si) => {
          const isOn = !highlight || highlight === s.id;
          return (
            <polyline
              key={s.id}
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
              fill="none"
              stroke={seriesColor(si)}
              strokeWidth={highlight === s.id ? 3 : 1.75}
              opacity={isOn ? 1 : 0.25}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            >
              <title>{s.name}</title>
            </polyline>
          );
        })}
      </svg>
      <div className="flex justify-between text-[10px] text-muted">
        {data.intervals.map((interval, i) => (
          <span key={interval.key}>{(n - 1 - i) % labelEvery === 0 ? interval.label : ''}</span>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {series.map((s, si) => (
          <Link
            key={s.id}
            href={protoHref({ ...location, group: s.id, category: undefined })}
            scroll={false}
            className={`flex items-center gap-1.5 ${highlight && highlight !== s.id ? 'text-muted' : ''}`}
          >
            <span className="size-2 rounded-full" style={{ background: seriesColor(si) }} />
            {s.name}
          </Link>
        ))}
      </div>
    </figure>
  );
}
