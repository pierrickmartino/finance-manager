'use client';

import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { SECTION_TITLE_CLASS } from '@/components/surface';
import type { ProtoData } from './data';
import {
  EASE_OUT,
  ProtoPage,
  Rolling,
  heightIn,
  linePath,
  rangeOf,
  useMoney,
  useSignedMoney,
} from './parts';
import type { Slots } from './slots';

/**
 * PROTOTYPE, throwaway. B, Bento: the whole page in one screen, no scrolling. A tile opens in
 * place into its full section while every other tile folds into a rail of live figures, so the
 * overview is never lost and any other section is one click away.
 */

type TileMode = 'overview' | 'focus' | 'rail';

interface Tile {
  id: string;
  title: string;
  /** Its place in the overview from `xl` up: grid column and row. */
  column: string;
  row: string;
  /** Its one figure, all the rail shows. */
  figure: string;
  /** What the rail shows instead, when the overview has no one figure. */
  railFigure?: string;
  isNegative?: boolean;
  overview: ReactNode;
  focus: ReactNode;
}

const MORPH = { type: 'spring', stiffness: 220, damping: 30 } as const;
/** The rail beside an open tile: seven tiles, one row each. */
const FOCUS_AREA = { column: '1 / span 9', row: '1 / span 7' };

/** A section's own frame and title are dropped inside a tile: the tile has both. */
const UNFRAMED_CLASS =
  '[&>section]:border-0 [&>section]:bg-transparent [&>section]:p-0 [&>*]:border-0 [&>*]:bg-transparent [&>*]:p-0 [&>section>:first-child]:hidden';

function WorthLine({ data, isTall = false }: { data: ProtoData; isTall?: boolean }) {
  const values = [data.worthStart, ...data.worthEnds];
  const range = rangeOf(values);
  const line = linePath(
    values.map((value, i) => ({
      x: (i / (values.length - 1)) * 100,
      y: heightIn(range, value),
    })),
  );
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={`w-full overflow-visible ${isTall ? 'h-72' : 'min-h-20 flex-1 xl:h-0'}`}
    >
      <path d={`${line} L100,100 L0,100 Z`} className="fill-ramp-5/35" />
      <motion.path
        d={line}
        fill="none"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        className="stroke-ramp-1"
        initial={{ clipPath: 'inset(-10% 100% -10% 0%)' }}
        animate={{ clipPath: 'inset(-10% 0% -10% 0%)' }}
        transition={{ duration: 0.9, ease: EASE_OUT }}
      />
    </svg>
  );
}

/** Income down to the change in Net worth, each step starting where the last one ended. */
function Bridge({ data }: { data: ProtoData }) {
  const money = useMoney();
  const steps = data.rows
    .filter((row) => !['profit', 'netCashFlow', 'netWorthChange'].includes(row.id))
    .map((row) => ({ ...row, move: row.id === 'expense' ? -row.value : row.value }));
  const total = data.rows.find((row) => row.id === 'netWorthChange');
  const ends = steps.map((_, i) => steps.slice(0, i + 1).reduce((sum, { move }) => sum + move, 0));
  const range = {
    low: Math.min(0, ...ends),
    high: Math.max(1, ...ends),
  };
  const bars = [
    ...steps.map((step, i) => ({
      id: step.id,
      label: step.label,
      value: step.move,
      from: ends[i - 1] ?? 0,
      to: ends[i] ?? 0,
    })),
    ...(total
      ? [{ id: total.id, label: 'Change', value: total.value, from: 0, to: total.value }]
      : []),
  ];
  return (
    <div className="flex min-h-32 flex-1 gap-2">
      {bars.map((bar, i) => {
        const top = heightIn(range, Math.max(bar.from, bar.to));
        const foot = heightIn(range, Math.min(bar.from, bar.to));
        const isTotal = bar.id === 'netWorthChange';
        return (
          <div key={bar.id} className="flex min-w-0 flex-1 flex-col text-center">
            <div className="relative flex-1">
              <motion.div
                className={`absolute inset-x-0 rounded-sm ${isTotal ? 'bg-ramp-1' : bar.value < 0 ? 'bg-ramp-4' : 'bg-ramp-2'}`}
                style={{
                  top: `${top}%`,
                  height: `max(2px, ${foot - top}%)`,
                  transformOrigin: bar.value < 0 ? 'top' : 'bottom',
                }}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.45, ease: EASE_OUT, delay: 0.08 * i }}
              />
            </div>
            <p className="mt-2 text-xs tabular-nums">{money(bar.value).replace('CHF ', '')}</p>
            <p className="truncate text-xs text-muted" title={bar.label}>
              {bar.label}
            </p>
          </div>
        );
      })}
    </div>
  );
}

const TREE_TONES = ['bg-ramp-3', 'bg-ramp-4', 'bg-ramp-5'] as const;

/** The Categories as areas: the largest take columns, the small ones share the last. */
function SpendingMap({ data }: { data: ProtoData }) {
  const money = useMoney();
  const named = data.categories.slice(0, 3);
  const small = data.categories.slice(6);
  const rest = data.categories.slice(3, 6);
  const total = (items: ProtoData['categories']) =>
    items.reduce((sum, item) => sum + item.total, 0);
  const cell = (category: ProtoData['categories'][number], tone: string) => (
    <div
      key={category.key}
      style={{ flexGrow: category.total, flexBasis: 0 }}
      className={`min-h-0 min-w-0 overflow-hidden rounded-md px-2 py-1 text-xs ${category.isUnclassified ? 'bg-warning-tint text-warning' : `${tone} ${tone === 'bg-ramp-3' ? 'text-paper' : 'text-ink'}`}`}
    >
      <p className="truncate font-medium">{category.name}</p>
      <p className="truncate tabular-nums">{money(category.total).replace('CHF ', '')}</p>
    </div>
  );
  return (
    <div className="flex min-h-44 flex-1 gap-1">
      {named[0] && (
        <div className="flex" style={{ flexGrow: named[0].total, flexBasis: 0 }}>
          {cell(named[0], TREE_TONES[0])}
        </div>
      )}
      <div
        className="flex min-w-0 flex-col gap-1"
        style={{ flexGrow: total(named.slice(1)), flexBasis: 0 }}
      >
        {named.slice(1).map((category) => cell(category, TREE_TONES[1]))}
      </div>
      <div
        className="flex min-w-24 flex-col gap-1"
        style={{ flexGrow: total([...rest, ...small]), flexBasis: 0 }}
      >
        {rest.map((category) => cell(category, TREE_TONES[2]))}
        {small.length > 0 && (
          <div
            style={{ flexGrow: total(small), flexBasis: 0 }}
            className="min-h-0 overflow-hidden rounded-md bg-sunken px-2 py-1 text-xs"
          >
            <p className="truncate font-medium">{small.length} more</p>
            <p className="truncate tabular-nums">{money(total(small)).replace('CHF ', '')}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function ProfitColumns({ data }: { data: ProtoData }) {
  const points = data.rows.find((row) => row.id === 'profit')?.sparkline ?? [];
  const range = {
    low: Math.min(0, ...points.map(({ value }) => value)),
    high: Math.max(1, ...points.map(({ value }) => value)),
  };
  const zero = heightIn(range, 0);
  return (
    <div aria-hidden className="flex min-h-24 flex-1 flex-col">
      <div className="relative flex flex-1 gap-1">
        {points.map((point, i) => {
          const edge = heightIn(range, point.value);
          return (
            <div key={data.intervals[i]?.key} className="relative flex-1">
              <motion.div
                className={`absolute inset-x-0 rounded-sm ${point.value < 0 ? 'bg-negative' : 'bg-ramp-3'} ${point.isPartial ? 'opacity-50' : ''}`}
                style={{
                  top: `${Math.min(edge, zero)}%`,
                  height: `${Math.abs(edge - zero)}%`,
                  transformOrigin: point.value < 0 ? 'top' : 'bottom',
                }}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.45, ease: EASE_OUT, delay: 0.02 * i }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted">
        <span>{data.intervals[0]?.label}</span>
        <span>{data.intervals.at(-1)?.label}</span>
      </div>
    </div>
  );
}

/** What each complete month spent; the line is the average of those before the latest. */
function SpentBars({ insight }: { insight: NonNullable<ProtoData['insight']> }) {
  return (
    <div aria-hidden className="relative flex min-h-12 flex-1 items-end gap-1">
      {insight.bars.map((bar, i) => (
        <motion.div
          key={bar.label}
          className={`flex-1 origin-bottom rounded-sm ${bar.isLatest ? 'bg-ramp-1' : 'bg-ramp-4'}`}
          style={{ height: `${bar.share * 100}%` }}
          initial={{ scaleY: 0 }}
          animate={{ scaleY: 1 }}
          transition={{ duration: 0.45, ease: EASE_OUT, delay: 0.02 * i }}
        />
      ))}
      <div
        className="absolute inset-x-0 border-t border-dashed border-ink-soft"
        style={{ bottom: `${insight.averageShare * 100}%` }}
      />
    </div>
  );
}

function BankList({ data }: { data: ProtoData }) {
  const money = useMoney();
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {data.balances.liquidAssets.items.slice(0, 4).map((item) => (
        <li key={item.key}>
          <p className="flex justify-between gap-2">
            <span className="truncate">{item.name}</span>
            <span className="tabular-nums">{money(item.value ?? 0)}</span>
          </p>
          <div className="mt-1 h-1 rounded-full bg-sunken">
            <motion.div
              className={`h-full origin-left rounded-full ${(item.value ?? 0) < 0 ? 'bg-negative' : 'bg-ramp-3'}`}
              style={{ width: `${item.share * 100}%` }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.5, ease: EASE_OUT }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function RecentList({ data }: { data: ProtoData }) {
  const fmt = useFormatter();
  return (
    <ul className="flex flex-col text-sm">
      {data.recent.slice(0, 4).map((item) => (
        <li key={item.id} className="flex justify-between gap-3 border-t border-rule py-1.5">
          <span className="truncate">{item.name}</span>
          <span className="whitespace-nowrap tabular-nums">
            {fmt.amount(item.amount, { currency: item.currency })}
          </span>
        </li>
      ))}
    </ul>
  );
}

function RateLine({ data }: { data: ProtoData }) {
  const rates = data.fx.points.map(({ rate }) => Number(rate));
  if (rates.length < 2) return null;
  const range = rangeOf(rates);
  const path = rates
    .map((rate, i) => `${i ? 'L' : 'M'}${(i / (rates.length - 1)) * 100},${heightIn(range, rate)}`)
    .join(' ');
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="min-h-12 w-full flex-1 xl:h-0"
    >
      <path
        d={path}
        fill="none"
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
        className="stroke-ramp-2"
      />
    </svg>
  );
}

function useTiles(data: ProtoData, slots: Slots): Tile[] {
  const money = useMoney();
  const signed = useSignedMoney();
  const fmt = useFormatter();
  const row = (id: string) => data.rows.find((candidate) => candidate.id === id);
  const profit = row('profit')?.value ?? 0;
  const spent = data.categories.reduce((sum, { total }) => sum + total, 0);
  const average = data.facts.at(-1);
  return [
    {
      id: 'worth',
      title: 'Net worth',
      column: '1 / span 5',
      row: '1 / span 3',
      figure: money(data.netWorth.value),
      overview: (
        <>
          <p className="text-sm text-muted tabular-nums">
            {signed(data.netWorth.value - data.worthStart)} over the Period
          </p>
          <WorthLine data={data} />
        </>
      ),
      focus: (
        <div className="flex flex-col gap-6">
          <WorthLine data={data} isTall />
          <dl className="grid grid-cols-2 gap-x-6 text-sm sm:grid-cols-3 lg:grid-cols-4">
            {data.intervals.map((interval, i) => (
              <div key={interval.key} className="flex justify-between border-t border-rule py-2">
                <dt className="text-muted">{interval.label}</dt>
                <dd className="tabular-nums">{money(data.worthEnds[i] ?? 0)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ),
    },
    {
      id: 'statement',
      title: 'Profit and loss',
      column: '6 / span 4',
      row: '1 / span 3',
      figure: money(profit),
      isNegative: profit < 0,
      overview: <Bridge data={data} />,
      focus: slots.statement,
    },
    {
      id: 'recent',
      title: 'Recent transactions',
      column: '10 / span 3',
      row: '1 / span 2',
      figure: '',
      railFigure: data.recent[0]
        ? fmt.amount(data.recent[0].amount, { currency: data.recent[0].currency })
        : '',
      overview: <RecentList data={data} />,
      focus: slots.recent,
    },
    {
      id: 'spending',
      title: 'Spending by Category',
      column: '1 / span 4',
      row: '4 / span 4',
      figure: money(spent),
      overview: <SpendingMap data={data} />,
      focus: slots.spending,
    },
    {
      id: 'intervals',
      title: `${average ? 'Average Profit' : 'Profit'} per ${data.grain}`,
      column: '5 / span 5',
      row: '4 / span 2',
      figure: average ? money(average.value) : '',
      overview: <ProfitColumns data={data} />,
      focus: slots.intervals,
    },
    {
      id: 'balances',
      title: 'Account balances',
      column: '10 / span 3',
      row: '3 / span 3',
      figure: money(data.balances.net.total ?? 0),
      overview: <BankList data={data} />,
      focus: slots.balances,
    },
    {
      id: 'insight',
      title: data.insight?.headline ?? 'Spending insight',
      column: '5 / span 5',
      row: '6 / span 2',
      figure: data.insight?.detail[1] ?? '',
      overview: data.insight && (
        <>
          <p className="text-sm text-pretty text-ink-soft">{data.insight.detail.join('')}</p>
          <SpentBars insight={data.insight} />
        </>
      ),
      focus: slots.insight,
    },
    {
      id: 'fx',
      title: 'EUR FX rate',
      column: '10 / span 3',
      row: '6 / span 2',
      figure: data.fx.end ? fmt.rate(data.fx.end.rate) : '',
      overview: <RateLine data={data} />,
      focus: slots.fx,
    },
  ];
}

const FIGURE_SIZE: Record<TileMode, string> = {
  overview: 'text-2xl',
  focus: 'text-4xl',
  rail: 'text-lg',
};

interface TileCardProps {
  tile: Tile;
  mode: TileMode;
  style: CSSProperties;
  /** Its place in the staggered entrance. */
  index: number;
  onToggle: () => void;
}

function TileCard({ tile, mode, style, index, onToggle }: TileCardProps) {
  const isFocus = mode === 'focus';
  const figure = mode === 'rail' ? (tile.railFigure ?? tile.figure) : tile.figure;
  return (
    <motion.article
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ layout: MORPH, opacity: { duration: 0.35, delay: index * 0.04 } }}
      style={{ ...style, borderRadius: 10 }}
      className={`relative flex min-h-0 min-w-0 flex-col overflow-hidden border bg-surface xl:[grid-column:var(--tile-column)] xl:[grid-row:var(--tile-row)] ${isFocus ? 'z-10 order-first col-span-2 border-rule-strong' : 'border-rule hover:border-rule-strong hover:bg-sunken'} ${mode === 'overview' ? 'max-xl:col-span-2 md:max-xl:col-span-1' : ''}`}
    >
      <motion.header
        layout="position"
        transition={{ layout: MORPH }}
        className={`flex justify-between gap-x-3 px-4 ${mode === 'rail' ? 'h-full flex-col justify-center py-2' : 'flex-wrap items-baseline pt-3'}`}
      >
        <h2 className={mode === 'rail' ? 'truncate text-xs text-muted' : SECTION_TITLE_CLASS}>
          <button
            type="button"
            aria-expanded={isFocus}
            onClick={onToggle}
            className={isFocus ? '' : 'text-left after:absolute after:inset-0 after:z-10'}
          >
            {tile.title}
          </button>
        </h2>
        {isFocus ? (
          <button
            type="button"
            onClick={onToggle}
            className="text-sm text-accent-ink hover:underline"
          >
            Back to overview
          </button>
        ) : (
          figure && (
            <p
              className={`font-display tracking-tight ${FIGURE_SIZE[mode]} ${tile.isNegative ? 'text-negative' : ''}`}
            >
              <Rolling text={figure} />
            </p>
          )
        )}
      </motion.header>
      <AnimatePresence mode="popLayout" initial={false}>
        {mode !== 'rail' && (
          <motion.div
            key={mode}
            layout="position"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.25, delay: 0.12 } }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            transition={{ layout: MORPH }}
            className={
              isFocus
                ? `min-h-0 flex-1 overflow-y-auto p-4 ${UNFRAMED_CLASS}`
                : 'flex min-h-0 flex-1 flex-col gap-2 px-4 pt-2 pb-4'
            }
          >
            {isFocus ? tile.focus : tile.overview}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

export function VariantB({ data, slots }: { data: ProtoData; slots: Slots }) {
  const tiles = useTiles(data, slots);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const rail = tiles.filter((tile) => tile.id !== open);
  return (
    <MotionConfig reducedMotion="user">
      <ProtoPage data={data}>
        <div className="grid grid-cols-2 gap-3 xl:h-[calc(100dvh-9.5rem)] xl:min-h-170 xl:grid-cols-12 xl:grid-rows-7">
          {tiles.map((tile, index) => {
            const mode: TileMode = !open ? 'overview' : tile.id === open ? 'focus' : 'rail';
            const area = {
              overview: tile,
              focus: FOCUS_AREA,
              rail: { column: '10 / span 3', row: `${rail.indexOf(tile) + 1} / span 1` },
            }[mode];
            return (
              <TileCard
                key={tile.id}
                tile={tile}
                mode={mode}
                index={index}
                style={{ '--tile-column': area.column, '--tile-row': area.row } as CSSProperties}
                onToggle={() => setOpen(tile.id === open ? null : tile.id)}
              />
            );
          })}
        </div>
      </ProtoPage>
    </MotionConfig>
  );
}
