'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { RollingAmount } from '@/components/rolling-amount';
import { GROUP_LABEL_CLASS, SMALL_BUTTON_CLASS } from '@/components/surface';
import type { CategoryGroupType } from '@/server/services/categories';
import { averageOf, sum, type ProtoCategory, type ProtoGroup, type VariantProps } from './model';
import { MiniBars, NodeLinks, RecentList, Segments, useMoney } from './parts';

/** PROTOTYPE B, Playback: one playhead over the Intervals; the ranking follows it. */

const STEP_MS = 1100;
const TYPES = [
  { key: 'expense', label: 'Expense' },
  { key: 'income', label: 'Income' },
  { key: 'capital', label: 'Capital' },
] as const;
const LEVELS = [
  { key: 'groups', label: 'Groups' },
  { key: 'categories', label: 'Categories' },
] as const;

type Row = ProtoGroup | ProtoCategory;

export function VariantB({ groups, periodLabel }: VariantProps) {
  const money = useMoney();
  const [type, setType] = useState<CategoryGroupType>('expense');
  const [level, setLevel] = useState<'groups' | 'categories'>('categories');
  /** The Interval under the playhead; null reads the whole Period. */
  const [picked, setPicked] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const ofType = groups.filter((group) => group.type === type);
  const rows: Row[] = level === 'groups' ? ofType : ofType.flatMap((group) => group.categories);
  const intervals = groups[0]?.intervals ?? [];
  const last = intervals.length - 1;
  // A shorter Period may have fewer Intervals than the one the playhead was set on.
  const at = picked === null ? null : Math.min(picked, last);
  const totals = intervals.map((_, i) => sum(ofType.map((group) => group.intervals[i]!.value)));

  const valueAt = (row: Row, index: number | null) =>
    index === null ? row.total : row.intervals[index]!.value;
  const ranked = rows
    .filter((row) => valueAt(row, at) > 0)
    .toSorted((a, b) => valueAt(b, at) - valueAt(a, at));
  const quiet = rows.filter((row) => valueAt(row, at) <= 0);
  // One scale across every Interval, so a bar that grows really is a larger amount.
  const max =
    at === null
      ? Math.max(1, ...rows.map((row) => row.total))
      : Math.max(1, ...rows.flatMap((row) => row.intervals.map((interval) => interval.value)));

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setTimeout(() => {
      const next = at === null ? 0 : at + 1;
      if (next > last) setIsPlaying(false);
      else setPicked(next);
    }, STEP_MS);
    return () => clearTimeout(timer);
  }, [isPlaying, at, last]);

  const pick = (index: number | null) => {
    setIsPlaying(false);
    setPicked(index);
  };
  const play = () => {
    if (!isPlaying && (at === null || at === last)) setPicked(0);
    setIsPlaying(!isPlaying);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <p className="text-sm text-muted">
            {TYPES.find((option) => option.key === type)!.label} ·{' '}
            {at === null ? periodLabel : intervals[at]!.name}
          </p>
          <p className="font-display text-4xl tracking-tight tabular-nums sm:text-5xl">
            <RollingAmount text={money(at === null ? sum(totals) : totals[at]!)} />
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Segments label="Type" options={TYPES} value={type} onChange={setType} />
          <Segments label="Rows" options={LEVELS} value={level} onChange={setLevel} />
        </div>
      </div>

      <Timeline
        names={intervals.map((interval) => interval.name)}
        partial={intervals.map((interval) => interval.isPartial)}
        totals={totals}
        at={at}
        onPick={pick}
      />
      <div className="flex gap-2">
        <button
          type="button"
          className={SMALL_BUTTON_CLASS}
          onClick={play}
          disabled={intervals.length < 2}
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          className={SMALL_BUTTON_CLASS}
          onClick={() => pick(null)}
          disabled={at === null}
        >
          Whole Period
        </button>
      </div>

      <ol aria-label={`${level} by amount`} className="border-t border-rule">
        <AnimatePresence initial={false} mode="popLayout">
          {ranked.map((row, index) => (
            <RankRow
              key={row.id}
              row={row}
              rank={index + 1}
              value={valueAt(row, at)}
              max={max}
              average={at === null ? null : averageOf(row)}
              markedKey={at === null ? undefined : intervals[at]!.key}
              isOpen={row.id === openId}
              onToggle={() => setOpenId(row.id === openId ? null : row.id)}
              onPick={pick}
            />
          ))}
        </AnimatePresence>
      </ol>
      {quiet.length > 0 && (
        <motion.p layout="position" className="text-xs text-muted">
          Nothing to rank:{' '}
          {quiet
            .map((row) => {
              const value = valueAt(row, at);
              return value < 0 ? `${row.name} (${money(value)})` : row.name;
            })
            .join(', ')}
          .
        </motion.p>
      )}
    </div>
  );
}

interface TimelineProps {
  names: string[];
  partial: boolean[];
  totals: number[];
  at: number | null;
  onPick: (index: number) => void;
}

/** The type's total by Interval, and the playhead dragged across it. */
function Timeline({ names, partial, totals, at, onPick }: TimelineProps) {
  const money = useMoney();
  const ref = useRef<HTMLDivElement>(null);
  const count = totals.length;
  const max = Math.max(1, ...totals);

  const scrub = (event: PointerEvent) => {
    const box = ref.current!.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * count);
    const next = Math.min(count - 1, Math.max(0, index));
    if (next !== at) onPick(next);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const from = at ?? count;
    const next = {
      ArrowLeft: from - 1,
      ArrowRight: at === null ? 0 : from + 1,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onPick(Math.min(count - 1, Math.max(0, next)));
  };

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label="Interval"
      aria-valuemin={0}
      aria-valuemax={count - 1}
      aria-valuenow={at ?? 0}
      aria-valuetext={at === null ? 'Whole Period' : `${names[at]}, ${money(totals[at]!)}`}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        scrub(event);
      }}
      onPointerMove={(event) => event.buttons > 0 && scrub(event)}
      className="relative cursor-ew-resize touch-pan-y select-none"
    >
      <div className="flex h-36 items-end border-b border-rule-strong">
        {totals.map((total, i) => (
          <span key={names[i]} className="flex h-full flex-1 items-end px-0.5">
            <motion.span
              className={`w-full rounded-t-sm transition-colors ${
                i === at ? 'bg-accent' : 'bg-rule-strong'
              } ${partial[i] ? 'opacity-60' : ''}`}
              initial={{ height: 0 }}
              animate={{ height: `${(Math.max(0, total) / max) * 88}%` }}
            />
          </span>
        ))}
      </div>
      {at !== null && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute top-0 bottom-5 w-px bg-accent-ink"
          initial={false}
          animate={{ left: `${((at + 0.5) / count) * 100}%` }}
        >
          <span className="absolute -top-1 left-1/2 size-3 -translate-x-1/2 rounded-full bg-accent-ink" />
        </motion.span>
      )}
      <div aria-hidden className="flex h-5 items-end justify-between text-xs text-muted">
        <span>{names[0]}</span>
        <span>{names.at(-1)}</span>
      </div>
    </div>
  );
}

interface RankRowProps {
  row: Row;
  rank: number;
  value: number;
  max: number;
  average: number | null;
  markedKey: string | undefined;
  isOpen: boolean;
  onToggle: () => void;
  onPick: (index: number) => void;
  ref?: React.Ref<HTMLLIElement>;
}

function RankRow({
  row,
  rank,
  value,
  max,
  average,
  markedKey,
  isOpen,
  onToggle,
  onPick,
  ref,
}: RankRowProps) {
  const money = useMoney();
  const difference = average === null ? null : value - average;
  return (
    <motion.li
      ref={ref}
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="border-b border-rule bg-paper"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="grid w-full grid-cols-[1.5rem_1fr_auto] items-center gap-x-3 gap-y-1 py-2 text-left text-sm hover:bg-sunken sm:grid-cols-[1.5rem_13rem_1fr_9rem_10rem]"
      >
        <span className="text-right text-xs text-muted tabular-nums">{rank}</span>
        <span className="min-w-0 truncate">
          {row.name}
          {'groupName' in row && <span className="text-xs text-muted"> · {row.groupName}</span>}
        </span>
        <span className="relative order-last col-span-3 h-4 sm:order-none sm:col-span-1">
          <motion.span
            className="absolute inset-y-0 left-0 rounded-sm"
            style={{ background: row.color }}
            initial={{ width: 0 }}
            animate={{ width: `${(value / max) * 100}%` }}
          />
          {average !== null && average > 0 && (
            <span
              aria-hidden
              title="Its average"
              className="absolute -inset-y-1 w-0.5 bg-ink ring-1 ring-paper"
              style={{ left: `${(average / max) * 100}%` }}
            />
          )}
        </span>
        <span className="text-right font-medium">
          <RollingAmount text={money(value)} />
        </span>
        <span className="hidden text-right text-xs text-muted tabular-nums sm:block">
          {difference === 0 && 'at its average'}
          {difference !== null &&
            difference !== 0 &&
            `${money(Math.abs(difference))} ${difference > 0 ? 'above' : 'below'} avg`}
        </span>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="grid gap-x-10 gap-y-4 py-4 sm:pl-9 lg:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-3">
                <MiniBars node={row} markedKey={markedKey} onPick={onPick} />
                <NodeLinks node={row} />
              </div>
              {'recent' in row && (
                <div className="min-w-0">
                  <h3 className={GROUP_LABEL_CLASS}>Latest Transactions in the Period</h3>
                  <RecentList category={row} />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}
