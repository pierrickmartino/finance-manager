'use client';

import { MotionConfig, motion } from 'motion/react';
import Link from 'next/link';
import {
  useEffect,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { SECTION_TITLE_CLASS, SMALL_BUTTON_CLASS } from '@/components/surface';
import type { ProtoData } from './data';
import {
  EASE_OUT,
  LINK_CLASS,
  ProtoPage,
  Rolling,
  SPRING,
  heightIn,
  linePath,
  rangeOf,
  useMoney,
  useSignedMoney,
} from './parts';
import type { Slots } from './slots';

/**
 * PROTOTYPE, throwaway. A, Timeline: the page is one instrument with one control, the time axis.
 * Pointing at an interval re-reads every figure on it: the headline digits roll, the statement
 * rebalances and the Categories re-rank. Letting go reads the whole Period again.
 */

const PLAY_STEP_MS = 900;
const OPERATORS: Record<string, string> = {
  expense: '−',
  profit: '=',
  capital: '+',
  unclassified: '+',
  netCashFlow: '=',
  fxEffect: '+',
  valuationEffect: '+',
  otherBalanceChanges: '+',
  netWorthChange: '=',
};
const SUBTOTALS = new Set(['profit', 'netCashFlow', 'netWorthChange']);

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** The mean of a series' complete intervals; null with none. */
function averageOf(values: readonly number[], data: ProtoData): number | null {
  const complete = values.filter((_, i) => {
    const interval = data.intervals[i];
    return interval && !interval.isPartial && !interval.isToDate;
  });
  return complete.length === 0 ? null : sum(complete) / complete.length;
}

function toneOf(amount: number): string {
  if (amount === 0) return 'text-muted';
  return amount > 0 ? 'text-positive' : 'text-negative';
}

interface ReadingProps {
  data: ProtoData;
  /** The interval read; null for the whole Period. */
  at: number | null;
}

function Headline({ data, at }: ReadingProps) {
  const money = useMoney();
  const signed = useSignedMoney();
  const row = (id: string) => data.rows.find((candidate) => candidate.id === id);
  const valueOf = (id: string, i: number | null) =>
    i === null ? (row(id)?.value ?? 0) : (row(id)?.sparkline[i]?.value ?? 0);
  const worth = at === null ? data.netWorth.value : (data.worthEnds[at] ?? 0);
  const worthBefore =
    at === null || at === 0 ? data.worthStart : (data.worthEnds[at - 1] ?? data.worthStart);
  const interval = at === null ? null : data.intervals[at];
  const isToday = at === null || at === data.intervals.length - 1;
  const figures = [
    {
      label: 'Net worth',
      when: isToday ? 'Today' : `End of ${interval?.label}`,
      value: worth,
      href: at === null ? data.netWorth.href : null,
      note: `${signed(worth - worthBefore)} ${at === null ? 'over the Period' : `in ${interval?.label}`}`,
      tone: toneOf(worth - worthBefore),
      size: 'text-4xl sm:text-6xl',
    },
    ...(['profit', 'netCashFlow'] as const).map((id) => {
      const value = valueOf(id, at);
      const average = averageOf(row(id)?.sparkline.map((point) => point.value) ?? [], data);
      return {
        label: row(id)?.label ?? '',
        when: interval ? interval.label : 'Whole Period',
        value,
        href: at === null ? (row(id)?.href ?? null) : (data.rowHrefs[id]?.[at] ?? null),
        note:
          average === null
            ? ''
            : at === null
              ? `${money(average)} per ${data.grain} on average`
              : `${signed(value - average)} vs average`,
        tone: at === null || average === null ? 'text-muted' : toneOf(value - average),
        size: 'text-2xl sm:text-3xl',
      };
    }),
  ];
  return (
    <div className="flex flex-wrap items-end gap-x-12 gap-y-4">
      {figures.map((figure) => (
        <div key={figure.label} className="min-w-0">
          <h2 className="text-sm">
            <span className="font-medium">{figure.label}</span>{' '}
            <span className="text-muted">{figure.when}</span>
          </h2>
          <p
            className={`mt-1 font-display tracking-tight ${figure.size} ${figure.label !== 'Net worth' && figure.value < 0 ? 'text-negative' : ''}`}
          >
            {figure.href ? (
              <Link href={figure.href}>
                <Rolling text={money(figure.value)} />
              </Link>
            ) : (
              <Rolling text={money(figure.value)} />
            )}
          </p>
          <p className={`mt-1 min-h-5 text-sm tabular-nums ${figure.tone}`}>{figure.note}</p>
        </div>
      ))}
    </div>
  );
}

interface StageProps extends ReadingProps {
  onPreview: (index: number | null) => void;
  onPick: (index: number | null) => void;
}

/** Net worth over the intervals' Profit, on one time axis that is the page's control. */
function Stage({ data, at, onPreview, onPick }: StageProps) {
  const money = useMoney();
  const count = data.intervals.length;
  const band = 100 / count;
  const range = rangeOf([data.worthStart, ...data.worthEnds]);
  const points = [data.worthStart, ...data.worthEnds].map((value, i) => ({
    x: i * band,
    y: heightIn(range, value),
  }));
  const line = linePath(points);
  const profits = data.rows.find((row) => row.id === 'profit')?.sparkline ?? [];
  const highest = Math.max(1, ...profits.map(({ value }) => value));
  const lowest = Math.max(0, ...profits.map(({ value }) => -value));
  const zero = (highest / (highest + lowest)) * 100;
  const shown = at ?? count - 1;
  const spoken =
    at === null
      ? 'Whole Period'
      : `${data.intervals[at]?.label}: Net worth ${money(data.worthEnds[at] ?? 0)}, Profit ${money(profits[at]?.value ?? 0)}`;

  const indexAt = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    return Math.min(count - 1, Math.max(0, Math.floor(share * count)));
  };
  const onKeyDown = (event: ReactKeyboardEvent) => {
    const from = at ?? count;
    const target: Record<string, number | null> = {
      ArrowLeft: Math.max(0, from - 1),
      ArrowRight: from + 1 >= count ? count - 1 : from + 1,
      Home: 0,
      End: count - 1,
      Escape: null,
    };
    if (!(event.key in target)) return;
    event.preventDefault();
    onPick(target[event.key] ?? null);
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Interval read"
      aria-valuemin={1}
      aria-valuemax={count}
      aria-valuenow={shown + 1}
      aria-valuetext={spoken}
      onKeyDown={onKeyDown}
      onPointerMove={(event) => {
        if (event.pointerType === 'mouse' && event.buttons === 0) onPreview(indexAt(event));
        else if (event.buttons > 0) onPick(indexAt(event));
      }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        const index = indexAt(event);
        onPick(index);
      }}
      onPointerLeave={() => onPreview(null)}
      className="relative cursor-ew-resize touch-pan-y select-none"
    >
      {/* The playhead: the band read, across both plots and the axis. */}
      <motion.div
        aria-hidden
        className="absolute inset-y-0 rounded-md bg-sunken"
        initial={false}
        animate={{ left: `${shown * band}%`, opacity: at === null ? 0 : 1 }}
        transition={SPRING}
        style={{ width: `${band}%` }}
      />
      <div aria-hidden className="relative h-52 sm:h-64">
        {[0.15, 0.5, 0.85].map((share) => (
          <div
            key={share}
            className="absolute inset-x-0 border-t border-rule/70"
            style={{ top: `${share * 100}%` }}
          >
            <span className="absolute left-0 bg-paper pr-1.5 text-xs text-muted tabular-nums -translate-y-1/2">
              {Math.round((range.high - share * (range.high - range.low)) / 100_000)}k
            </span>
          </div>
        ))}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          <motion.path
            d={`${line} L100,100 L0,100 Z`}
            className="fill-ramp-5/35"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.3 }}
          />
          <motion.path
            d={line}
            fill="none"
            vectorEffect="non-scaling-stroke"
            className="stroke-ramp-1"
            strokeWidth={2}
            initial={{ clipPath: 'inset(-10% 100% -10% 0%)' }}
            animate={{ clipPath: 'inset(-10% 0% -10% 0%)' }}
            transition={{ duration: 1.1, ease: EASE_OUT }}
          />
        </svg>
        <motion.div
          className="absolute size-3 rounded-full border-2 border-paper bg-accent"
          style={{ x: '-50%', y: '-50%' }}
          initial={false}
          animate={{
            left: `${(shown + 1) * band}%`,
            top: `${heightIn(range, data.worthEnds[shown] ?? 0)}%`,
          }}
          transition={SPRING}
        />
      </div>
      <div aria-hidden className="relative mt-3 h-28">
        <div
          className="absolute inset-x-0 border-t border-rule-strong"
          style={{ top: `${zero}%` }}
        />
        {profits.map((point, i) => {
          const height = (Math.abs(point.value) / (highest + lowest)) * 100;
          const isRead = at === null || at === i;
          const isPartial = data.intervals[i]?.isPartial || data.intervals[i]?.isToDate;
          return (
            <motion.div
              key={data.intervals[i]?.key}
              className={`absolute rounded-sm ${point.value < 0 ? 'bg-negative' : 'bg-ramp-3'} ${isPartial ? 'border border-dashed border-ink/50' : ''}`}
              style={{
                left: `calc(${i * band}% + 3px)`,
                width: `calc(${band}% - 6px)`,
                top: point.value < 0 ? `${zero}%` : `${zero - height}%`,
                height: `${height}%`,
                transformOrigin: point.value < 0 ? 'top' : 'bottom',
              }}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1, opacity: isRead ? (isPartial ? 0.6 : 1) : 0.35 }}
              transition={{
                scaleY: { duration: 0.6, ease: EASE_OUT, delay: 0.2 + i * 0.025 },
                opacity: { duration: 0.15 },
              }}
            />
          );
        })}
      </div>
      <div aria-hidden className="relative flex h-8 items-center">
        {data.intervals.map((interval, i) => (
          <span
            key={interval.key}
            style={{ width: `${band}%` }}
            className={`truncate text-center text-xs transition-colors ${at === i ? 'font-medium text-ink' : 'text-muted'} ${count > 8 && i % 2 ? 'max-sm:invisible' : ''}`}
          >
            {interval.short}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The statement at the playhead: each row's amount as a bar from a shared zero. */
function Statement({ data, at }: ReadingProps) {
  const money = useMoney();
  const valueOf = (row: ProtoData['rows'][number]) =>
    at === null ? row.value : (row.sparkline[at]?.value ?? 0);
  const largest = Math.max(
    1,
    ...data.rows.flatMap((row) =>
      at === null ? [Math.abs(row.value)] : row.sparkline.map(({ value }) => Math.abs(value)),
    ),
  );
  return (
    <ul>
      {data.rows.map((row) => {
        const value = valueOf(row);
        const href = at === null ? row.href : (data.rowHrefs[row.id]?.[at] ?? null);
        const share = (Math.abs(value) / largest) * 50;
        const isSubtotal = SUBTOTALS.has(row.id);
        const amount = <Rolling text={money(value)} />;
        return (
          <li
            key={row.id}
            className={`grid grid-cols-[minmax(0,1fr)_minmax(4rem,1.2fr)_8.5rem] items-center gap-4 border-t py-2 text-sm ${isSubtotal ? 'border-rule-strong font-semibold' : 'border-rule'}`}
          >
            <span className="truncate">
              <span aria-hidden className="inline-block w-4 font-normal text-muted">
                {OPERATORS[row.id]}
              </span>
              {row.label}
            </span>
            <span aria-hidden className="relative h-3">
              <span className="absolute inset-y-0 left-1/2 border-l border-rule-strong" />
              <motion.span
                className={`absolute inset-y-0 rounded-sm ${value < 0 ? 'bg-negative' : row.id === 'expense' ? 'bg-ramp-4' : 'bg-ramp-2'}`}
                initial={false}
                animate={{ left: `${value < 0 ? 50 - share : 50}%`, width: `${share}%` }}
                transition={SPRING}
              />
            </span>
            <span className={`text-right ${value < 0 ? 'text-negative' : ''}`}>
              {href ? (
                <Link href={href} className={`inline-block leading-none ${LINK_CLASS}`}>
                  {amount}
                </Link>
              ) : (
                amount
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Where money went at the playhead, re-ranked as it moves; the tick is each one's average. */
function Spending({ data, at }: ReadingProps) {
  const money = useMoney();
  const read = data.categories
    .map((category) => {
      const cell = at === null ? null : category.cells[at];
      const average = averageOf(
        category.cells.map(({ value }) => value),
        data,
      );
      return {
        ...category,
        value: cell ? cell.value : category.total,
        link: cell ? cell.href : category.href,
        average: at === null ? null : average,
      };
    })
    .toSorted((a, b) => b.value - a.value);
  const largest = Math.max(1, ...read.flatMap(({ value, average }) => [value, average ?? 0]));
  return (
    <ol>
      {read.map((category) => (
        <motion.li
          key={category.key}
          layout="position"
          transition={SPRING}
          className={`grid grid-cols-[minmax(0,1fr)_minmax(4rem,1.6fr)_7.5rem] items-center gap-4 border-t border-rule bg-paper py-2 text-sm ${category.value === 0 ? 'text-muted' : ''}`}
        >
          <span className="truncate">{category.name}</span>
          <span aria-hidden className="relative h-3">
            <motion.span
              className={`absolute inset-y-0 left-0 rounded-sm ${category.isUnclassified ? 'bg-warning' : 'bg-ramp-3'}`}
              initial={false}
              animate={{ width: `${(category.value / largest) * 100}%` }}
              transition={SPRING}
            />
            {category.average !== null && (
              <span
                className="absolute -inset-y-0.5 border-l-2 border-ink"
                style={{ left: `${(category.average / largest) * 100}%` }}
              />
            )}
          </span>
          <span className="text-right">
            {category.link ? (
              <Link href={category.link} className={`inline-block leading-none ${LINK_CLASS}`}>
                <Rolling text={money(category.value)} />
              </Link>
            ) : (
              <Rolling text={money(category.value)} />
            )}
          </span>
        </motion.li>
      ))}
    </ol>
  );
}

export function VariantA({ data, slots }: { data: ProtoData; slots: Slots }) {
  const count = data.intervals.length;
  // Held with the Period it was picked in, so another Period opens unread.
  const [held, setHeld] = useState<{ dates: string; index: number } | null>(null);
  const picked = held && held.dates === data.dates ? held.index : null;
  const [preview, setPreview] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const setPicked = (index: number | null) =>
    setHeld(index === null ? null : { dates: data.dates, index });
  const chosen = preview ?? picked;
  // A new Period may have fewer intervals than the last.
  const at = chosen !== null && chosen < count ? chosen : null;
  const interval = at === null ? null : data.intervals[at];

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setTimeout(() => {
      const next = picked === null ? 0 : picked + 1;
      setHeld(next >= count ? null : { dates: data.dates, index: next });
      if (next >= count) setIsPlaying(false);
    }, PLAY_STEP_MS);
    return () => clearTimeout(timer);
  }, [isPlaying, picked, count, data.dates]);

  const pick = (index: number | null) => {
    setIsPlaying(false);
    setPreview(null);
    setPicked(index);
  };
  const reading = interval
    ? `${interval.label}${interval.isToDate ? ', to date' : interval.isPartial ? ', partial' : ''}`
    : 'Whole Period';

  return (
    <MotionConfig reducedMotion="user">
      <ProtoPage data={data}>
        <div className="flex flex-col gap-8">
          <Headline data={data} at={at} />
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
              <button
                type="button"
                className={SMALL_BUTTON_CLASS}
                onClick={() => {
                  setPreview(null);
                  if (!isPlaying) setPicked(0);
                  setIsPlaying(!isPlaying);
                }}
              >
                {isPlaying ? 'Pause' : 'Play the Period'}
              </button>
              <p className="font-medium">{reading}</p>
              {picked === null ? (
                <p className="text-muted">
                  Point at a {data.grain} to read it. Click to hold it, or use ← and →.
                </p>
              ) : (
                <button
                  type="button"
                  className="text-accent-ink hover:underline"
                  onClick={() => pick(null)}
                >
                  Read the whole Period
                </button>
              )}
            </div>
            <Stage data={data} at={at} onPreview={setPreview} onPick={pick} />
            <p className="text-xs text-muted">
              Line: Net worth. Bars: Profit per {data.grain}. Dashed: partial or to date.
            </p>
          </div>
          <div className="grid gap-x-12 gap-y-8 xl:grid-cols-2">
            <section>
              <h2 className={`${SECTION_TITLE_CLASS} mb-3`}>
                Profit and loss <span className="text-sm text-muted">{reading}</span>
              </h2>
              <Statement data={data} at={at} />
            </section>
            <section>
              <h2 className={`${SECTION_TITLE_CLASS} mb-3`}>
                Spending by Category{' '}
                <span className="text-sm text-muted">
                  {reading}
                  {at !== null && ', tick at the average'}
                </span>
              </h2>
              <Spending data={data} at={at} />
            </section>
          </div>
          <section className="border-t border-rule pt-6">
            <h2 className={`${SECTION_TITLE_CLASS} mb-3`}>Today, whatever the Period</h2>
            <div className="grid gap-5 xl:grid-cols-2">
              {slots.recent}
              {slots.balances}
            </div>
          </section>
          {slots.fx}
        </div>
      </ProtoPage>
    </MotionConfig>
  );
}
