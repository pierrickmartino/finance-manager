'use client';

import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';
import { RollingAmount } from '@/components/rolling-amount';
import { SECTION_TITLE_CLASS, TILE_CLASS } from '@/components/surface';
import { FIGURE_LINK_CLASS } from '../../card/figure-link';
import { categoriesOf, firstType, latestComplete, typesOf, valueAt, type Row } from './model';
import { Moving, TypeToggle, useMoney, type VariantProps } from './parts';

/** The axis: percent away from the Category's own Average, held at its ends past them. */
const AXIS = { from: -110, to: 160 } as const;
const TICKS = [-100, -50, 0, 50, 100, 150] as const;
/** Within a tenth of its Average a Category is usual (ADR-0037). */
const USUAL = 10;
const DOT = { min: 10, max: 38 } as const;
/** Dots nearer than this along the axis, in percent of its width, step apart up and down. */
const CROWDED = 4;
const STEPS = [0, -14, 14, -22, 22] as const;
const MOVERS = 8;

const placeOf = (percent: number) =>
  ((Math.min(AXIS.to, Math.max(AXIS.from, percent)) - AXIS.from) / (AXIS.to - AXIS.from)) * 100;

interface Dot {
  row: Row & { group: string };
  value: number;
  /** Money away from usual. */
  gap: number;
  percent: number;
  left: number;
  top: number;
  size: number;
}

function dotsAt(rows: readonly (Row & { group: string })[], at: number): Dot[] {
  const compared = rows.filter((row) => row.average);
  const largest = Math.max(1, ...compared.map((row) => Math.abs(row.average!)));
  const dots = compared
    .map((row) => {
      const value = valueAt(row, at);
      const gap = value - row.average!;
      const percent = (gap / Math.abs(row.average!)) * 100;
      // Its area is what it usually costs, so a dot keeps its size as it moves.
      const size = DOT.min + (DOT.max - DOT.min) * Math.sqrt(Math.abs(row.average!) / largest);
      return { row, value, gap, percent, size, left: placeOf(percent), top: 0 };
    })
    .toSorted((a, b) => a.left - b.left);
  return dots.map((dot, i) => {
    const near = dots
      .slice(0, i)
      .filter((other) => other.row.group === dot.row.group && dot.left - other.left < CROWDED);
    return { ...dot, top: STEPS[near.length % STEPS.length]! };
  });
}

/**
 * PROTOTYPE C, "Unusual": what was out of the ordinary? Every Category is a dot set by how far the
 * Interval strayed from its own Average, a lane per group. Changing Interval sends each dot from
 * where it was to where it is; the ranked list says the same in francs.
 */
export function VariantC({ map, controls }: VariantProps) {
  const money = useMoney();
  const types = typesOf(map);
  const [typeLabel, setTypeLabel] = useState(firstType(types));
  const [at, setAt] = useState(() => latestComplete(map.columns));
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const type = types.find(({ label }) => label === typeLabel) ?? types[0]!;
  const dots = dotsAt(categoriesOf(type), at);
  const lanes = [...new Set(categoriesOf(type).map((row) => row.group))].filter((lane) =>
    dots.some((dot) => dot.row.group === lane),
  );
  const movers = dots
    .filter((dot) => Math.abs(dot.percent) >= USUAL)
    .toSorted((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  const gap = dots.reduce((sum, dot) => sum + dot.gap, 0);
  const column = map.columns[at]!;
  const compared = map.columns.flatMap((item, c) => (item.isPartial ? [] : [{ item, c }]));

  if (compared.length === 0)
    return (
      <p className={`${TILE_CLASS} text-sm text-muted`}>
        No complete {map.interval} in this Period, so there is no Average to compare with.
      </p>
    );

  return (
    <Moving>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <TypeToggle types={types} value={type.label} onChange={setTypeLabel} />
          <div className="ml-auto">{controls}</div>
        </div>

        <div>
          <p className="text-sm text-muted">
            {type.label}, {column.fullLabel}, against each Category&apos;s own Average
          </p>
          <p className="font-display text-4xl tracking-tight tabular-nums">
            <RollingAmount text={money.chf(Math.abs(gap))} />{' '}
            <span className="text-2xl text-ink-soft">{gap >= 0 ? 'above' : 'below'} usual</span>
          </p>
        </div>

        <div role="group" aria-label="Interval" className="flex flex-wrap gap-1">
          {compared.map(({ item, c }) => (
            <button
              key={item.fullLabel}
              type="button"
              aria-pressed={c === at}
              aria-label={item.fullLabel}
              onClick={() => setAt(c)}
              className={`touch-target relative rounded-md px-3 py-1.5 text-sm font-medium ${
                c === at ? 'text-accent-ink' : 'text-ink-soft hover:bg-sunken hover:text-ink'
              }`}
            >
              {c === at && (
                <motion.span
                  layoutId="unusual-interval"
                  className="absolute inset-0 rounded-md bg-accent-tint"
                />
              )}
              <span className="relative">{item.label}</span>
            </button>
          ))}
        </div>

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <section aria-label="Distance from usual" className={`${TILE_CLASS} min-w-0`}>
            <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-3 text-xs text-muted sm:grid-cols-[7rem_minmax(0,1fr)]">
              <span />
              <div className="relative h-5" aria-hidden>
                {TICKS.map((tick) => (
                  <span
                    key={tick}
                    className={`absolute -translate-x-1/2 tabular-nums ${tick % 100 === 0 ? '' : 'max-sm:hidden'}`}
                    style={{ left: `${placeOf(tick)}%` }}
                  >
                    {tick === 0 ? 'usual' : `${tick > 0 ? '+' : ''}${tick}%`}
                  </span>
                ))}
              </div>
              {lanes.map((lane) => (
                <Lane
                  key={lane}
                  name={lane}
                  dots={dots.filter((dot) => dot.row.group === lane)}
                  at={at}
                  labelled={movers.slice(0, 3)}
                  activeKey={activeKey}
                  onActivate={setActiveKey}
                />
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">
              A dot&apos;s size is the Category&apos;s Average. Partial Intervals are not compared.
            </p>
          </section>

          <section aria-label="Largest differences" className={`${TILE_CLASS} flex flex-col gap-3`}>
            <h2 className={SECTION_TITLE_CLASS}>Largest differences</h2>
            {movers.length === 0 && (
              <p className="text-sm text-muted">Every Category was within a tenth of usual.</p>
            )}
            <ol className="relative -mx-2 flex flex-col">
              <AnimatePresence initial={false} mode="popLayout">
                {movers.slice(0, MOVERS).map((dot) => (
                  <Mover
                    key={dot.row.key}
                    dot={dot}
                    at={at}
                    isActive={dot.row.key === activeKey}
                    onActivate={setActiveKey}
                  />
                ))}
              </AnimatePresence>
            </ol>
          </section>
        </div>
      </div>
    </Moving>
  );
}

interface LaneProps {
  name: string;
  dots: readonly Dot[];
  at: number;
  /** The dots that carry their name: the few that moved the most money. */
  labelled: readonly Dot[];
  activeKey: string | null;
  onActivate: (key: string | null) => void;
}

function Lane({ name, dots, at, labelled, activeKey, onActivate }: LaneProps) {
  const money = useMoney();
  return (
    <>
      <span className="self-center truncate border-rule text-sm text-ink-soft" title={name}>
        {name}
      </span>
      <div className="relative h-16 border-t border-rule">
        <span
          aria-hidden
          className="absolute inset-y-0 bg-sunken"
          style={{ left: `${placeOf(-USUAL)}%`, width: `${placeOf(USUAL) - placeOf(-USUAL)}%` }}
        />
        <span
          aria-hidden
          className="absolute inset-y-0 w-px bg-rule-strong"
          style={{ left: `${placeOf(0)}%` }}
        />
        {dots.map((dot) => {
          const { row, percent, size } = dot;
          const isActive = row.key === activeKey;
          const isNamed = isActive || (activeKey === null && labelled.includes(dot));
          const tone =
            Math.abs(percent) < USUAL
              ? 'bg-rule-strong'
              : percent > 0
                ? 'bg-ramp-3'
                : 'bg-ramp-below';
          return (
            <motion.div
              key={row.key}
              className={`absolute ${isNamed ? 'z-10' : ''}`}
              initial={false}
              animate={{ left: `${dot.left}%`, top: `calc(50% + ${dot.top}px)` }}
            >
              <Link
                href={row.cells[at]?.href ?? row.totalHref}
                aria-label={`${row.label}: ${money.full(dot.value)}, ${Math.round(percent)}% from usual`}
                onPointerEnter={() => onActivate(row.key)}
                onPointerLeave={() => onActivate(null)}
                onFocus={() => onActivate(row.key)}
                onBlur={() => onActivate(null)}
                className={`absolute -translate-1/2 rounded-full border border-surface transition-opacity ${tone} ${
                  activeKey !== null && !isActive ? 'opacity-30' : ''
                } ${isActive ? 'ring-2 ring-accent' : ''}`}
                style={{ width: size, height: size }}
              />
              {isNamed && (
                <span
                  aria-hidden
                  className={`pointer-events-none absolute -translate-y-1/2 rounded-sm bg-surface/90 px-1 whitespace-nowrap text-ink ${
                    dot.left > 65 ? 'right-0' : 'left-0'
                  }`}
                  style={
                    dot.left > 65 ? { marginRight: size / 2 + 3 } : { marginLeft: size / 2 + 3 }
                  }
                >
                  {row.name}
                </span>
              )}
            </motion.div>
          );
        })}
      </div>
    </>
  );
}

interface MoverProps {
  dot: Dot;
  at: number;
  isActive: boolean;
  onActivate: (key: string | null) => void;
}

function Mover({ dot, at, isActive, onActivate }: MoverProps) {
  const money = useMoney();
  const { row, gap, value } = dot;
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onPointerEnter={() => onActivate(row.key)}
      onPointerLeave={() => onActivate(null)}
      className={`flex w-full items-baseline justify-between gap-3 rounded-md px-2 py-1.5 ${isActive ? 'bg-sunken' : ''}`}
    >
      <span className="min-w-0">
        <span className="block truncate text-sm">{row.name}</span>
        <span className="block text-xs text-muted tabular-nums">
          {money.whole(value)}, usually {money.whole(row.average!)}
        </span>
      </span>
      <Link
        href={row.cells[at]?.href ?? row.totalHref}
        className={`shrink-0 text-sm font-medium tabular-nums ${FIGURE_LINK_CLASS}`}
      >
        {gap > 0 ? '+' : ''}
        {money.whole(gap)}
      </Link>
    </motion.li>
  );
}
