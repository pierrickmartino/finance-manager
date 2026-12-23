'use client';

import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { RollingAmount } from '@/components/rolling-amount';
import { SECONDARY_BUTTON_CLASS } from '@/components/surface';
import {
  categoriesOf,
  firstType,
  largestOf,
  latestComplete,
  sumAt,
  typesOf,
  valueAt,
  type Row,
} from './model';
import { Moving, TypeToggle, useMoney, type VariantProps } from './parts';

/** How long each Interval holds while it plays: the ranking settles before the next one. */
const PLAY_MS = 1100;

/**
 * PROTOTYPE B, "Timeline": when did it change? One Interval at a time, picked by dragging along
 * the Period or by playing it through. The Categories re-rank and their bars run past or short of
 * a fixed tick, their own Average.
 */
export function VariantB({ map, controls }: VariantProps) {
  const money = useMoney();
  const types = typesOf(map);
  const [typeLabel, setTypeLabel] = useState(firstType(types));
  const [at, setAt] = useState(() => latestComplete(map.columns));
  const [isPlaying, setIsPlaying] = useState(false);
  const type = types.find(({ label }) => label === typeLabel) ?? types[0]!;
  const rows = categoriesOf(type);
  const last = map.columns.length - 1;
  const column = map.columns[at]!;
  const total = sumAt(rows, at);
  const previous = at > 0 ? sumAt(rows, at - 1) : null;
  const scale = largestOf(rows);
  const ranked = rows
    .filter((row) => row.cells[at])
    .toSorted((a, b) => valueAt(b, at) - valueAt(a, at));

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setTimeout(() => {
      if (at >= last) setIsPlaying(false);
      else setAt(at + 1);
    }, PLAY_MS);
    return () => clearTimeout(timer);
  }, [isPlaying, at, last]);

  const pick = (next: number) => {
    setIsPlaying(false);
    setAt(Math.min(last, Math.max(0, next)));
  };
  const togglePlay = () => {
    if (!isPlaying && at >= last) setAt(0);
    setIsPlaying(!isPlaying);
  };

  return (
    <Moving>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <TypeToggle types={types} value={type.label} onChange={setTypeLabel} />
          <div className="ml-auto">{controls}</div>
        </div>

        <div className="sticky top-0 z-20 grid grid-cols-1 items-end gap-x-8 gap-y-3 border-b border-rule bg-paper py-3 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <div>
            <p className="text-sm text-muted">
              {type.label}, {column.fullLabel}
            </p>
            <p
              className="font-display text-4xl tracking-tight tabular-nums"
              title={money.full(total)}
            >
              <RollingAmount text={money.chf(total)} />
            </p>
            <p className="mt-1 text-xs text-muted tabular-nums">
              {previous === null
                ? 'First Interval of the Period'
                : `${total >= previous ? '+' : ''}${money.whole(total - previous)} vs ${map.columns[at - 1]!.fullLabel}`}
            </p>
          </div>
          <div className="flex min-w-0 items-end gap-3">
            <button
              type="button"
              onClick={togglePlay}
              className={`${SECONDARY_BUTTON_CLASS} w-16 shrink-0`}
            >
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <Scrubber
              rows={rows}
              columns={map.columns}
              at={at}
              onPick={pick}
              isUnclassified={type.isUnclassified}
            />
          </div>
        </div>

        <ol
          aria-label={`${type.label} by Category, ${column.fullLabel}`}
          className="relative flex flex-col"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {ranked.map((row) => (
              <RankedRow
                key={row.key}
                row={row}
                group={row.group}
                at={at}
                scale={scale}
                isUnclassified={type.isUnclassified}
              />
            ))}
          </AnimatePresence>
        </ol>
        {ranked.length === 0 && (
          <p className="text-sm text-muted">Nothing booked in {column.fullLabel}.</p>
        )}
        <p className="text-xs text-muted">
          Every bar shares one scale across the Period. The tick is the Category&apos;s own Average
          per {map.interval}.
        </p>
      </div>
    </Moving>
  );
}

interface ScrubberProps {
  rows: readonly Row[];
  columns: VariantProps['map']['columns'];
  at: number;
  onPick: (column: number) => void;
  isUnclassified: boolean;
}

/** The Period as bars to drag along: a slider, so the arrow keys, Home and End move it too. */
function Scrubber({ rows, columns, at, onPick, isUnclassified }: ScrubberProps) {
  const money = useMoney();
  const track = useRef<HTMLDivElement>(null);
  const totals = columns.map((_, c) => sumAt(rows, c));
  const largest = Math.max(1, ...totals.map(Math.abs));
  const pickAt = (event: PointerEvent) => {
    const box = track.current!.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    onPick(Math.min(columns.length - 1, Math.max(0, Math.floor(share * columns.length))));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const to = {
      ArrowLeft: at - 1,
      ArrowDown: at - 1,
      ArrowRight: at + 1,
      ArrowUp: at + 1,
      Home: 0,
      End: columns.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    onPick(to);
  };
  return (
    <div
      ref={track}
      role="slider"
      tabIndex={0}
      aria-label="Interval"
      aria-valuemin={0}
      aria-valuemax={columns.length - 1}
      aria-valuenow={at}
      aria-valuetext={`${columns[at]!.fullLabel}, ${money.full(totals[at]!)}`}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        pickAt(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) pickAt(event);
      }}
      className="relative flex min-w-0 flex-1 cursor-ew-resize touch-none rounded-md select-none"
    >
      <motion.span
        aria-hidden
        className="absolute inset-y-0 left-0 rounded-md bg-accent-tint"
        style={{ width: `${100 / columns.length}%` }}
        initial={false}
        animate={{ x: `${at * 100}%` }}
      />
      {columns.map((column, c) => (
        <span
          key={column.fullLabel}
          className="relative flex min-w-0 flex-1 flex-col gap-1 px-0.5 pt-1"
        >
          <span className="flex h-14 items-end">
            <motion.span
              className={`w-full rounded-sm ${
                c === at ? 'bg-accent' : isUnclassified ? 'bg-warning/60' : 'bg-ramp-4'
              } ${column.isPartial ? 'opacity-60' : ''}`}
              initial={false}
              animate={{ height: `${(Math.abs(totals[c]!) / largest) * 100}%` }}
            />
          </span>
          <span
            className={`truncate pb-1 text-center text-xs ${c === at ? 'text-ink' : 'text-muted'} ${
              columns.length > 8 && c % 2 !== at % 2 ? 'max-sm:invisible' : ''
            }`}
          >
            {column.label}
          </span>
        </span>
      ))}
    </div>
  );
}

interface RankedRowProps {
  row: Row;
  group: string;
  at: number;
  scale: number;
  isUnclassified: boolean;
}

function RankedRow({ row, group, at, scale, isUnclassified }: RankedRowProps) {
  const money = useMoney();
  const cell = row.cells[at]!;
  const share = (value: number) => (Math.min(scale, Math.abs(value)) / scale) * 100;
  const fill = cell.value < 0 ? 'bg-ramp-below' : isUnclassified ? 'bg-warning' : 'bg-ramp-3';
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="w-full"
    >
      <Link
        href={cell.href}
        title={money.full(cell.value)}
        className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-4 rounded-md px-2 py-1.5 hover:bg-sunken sm:grid-cols-[15rem_minmax(0,1fr)_5rem]"
      >
        <span className="truncate text-sm">
          {row.name} <span className="text-xs text-muted">{group}</span>
        </span>
        <span
          aria-hidden
          className="relative order-last col-span-full h-3 sm:order-none sm:col-span-1"
        >
          <motion.span
            className={`absolute inset-y-0 left-0 rounded-sm ${fill}`}
            initial={false}
            animate={{ width: `${Math.max(share(cell.value), 0.4)}%` }}
          />
          {row.average !== null && (
            <span
              className="absolute -inset-y-1 w-0.5 bg-ink"
              style={{ left: `${share(row.average)}%` }}
            />
          )}
        </span>
        <span className="text-right text-sm font-medium tabular-nums">
          <RollingAmount text={money.whole(cell.value)} />
        </span>
      </Link>
    </motion.li>
  );
}
