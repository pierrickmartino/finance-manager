'use client';

import { useFormatter } from '@/components/formatter-provider';
import { ROW_LINK_CLASS } from '@/components/surface';
import Link from 'next/link';
import { useId, useState } from 'react';
import type {
  AmountChange,
  CapitalDirection,
  LinkedTotal,
  RingChanges,
} from '@/lib/analytics/cards';
import { ringArcPath, type RingSlice } from '@/lib/reporting/ring';
import {
  RING,
  RING_LARGE_CLASS,
  RING_LAYOUT_CLASS,
  RING_LIST_CLASS,
  RING_SIZE_CLASS,
} from './card-layout';
import { GoneRow, RowChange, spokenChange } from './card-change';
import { flowTone } from './flow-tones';

/**
 * A Donut Card's mark on its card (docs/design-system/charts.md, "Charts"): a ring of its parts in
 * their flow's tones (`flowTone`: money in the ramp, money out reds), what is still Unclassified last in `warning-tint` edged in
 * `warning`, the total in the hole, and below or beside it (by the
 * Card's width) a list of every part with its amount and share. Pointing at a slice or a row,
 * or focusing a row, shows that part in the hole.
 *
 * A large ring (Analytics' Spending by Category) takes half the Card's width beside its list,
 * and its list names each part by its own name alone ("Car", not "Transport › Car"), its amount
 * without the Currency the hole names, and its share; the full name stays the row's accessible
 * name and tooltip.
 */

/** Radians left between neighbouring slices. */
const SLICE_GAP = 0.012;
/** At or above this share a part is the whole ring, drawn as a circle. */
const WHOLE = 0.999;

/** The width of a part's edge, on the ring and on its swatch, in SVG units. */
const EDGE_WIDTH = 1.5;

/** The swatch dot's radius, filling its 10-unit box. */
const SWATCH_RADIUS = 5;

interface Edge {
  className: string;
  width: number;
  dashes?: string;
}

const NO_EDGE: Edge = { className: '', width: 0 };

/** Unclassified's solid `warning` edge. */
const WARNING_EDGE: Edge = { className: 'stroke-warning', width: EDGE_WIDTH };

/**
 * A counter part's dashed outline, by the ring's direction: `negative` for money out among money
 * in, `positive` for a refund among expenses, whose reds would hide a `negative` one.
 */
const COUNTER_EDGE: Record<CapitalDirection, Edge> = {
  in: { className: 'stroke-negative', width: EDGE_WIDTH, dashes: '3 2' },
  out: { className: 'stroke-positive', width: EDGE_WIDTH, dashes: '3 2' },
};

/** How a part is drawn: its fill, its edge on the ring, and its swatch's edge in the list. */
interface SliceLook {
  /** A CSS colour. */
  fill: string;
  edge: Edge;
  swatchEdge: Edge;
}

/**
 * A part's look: a tone of its flow, "Other" in `rule-strong`, Unclassified in `warning-tint`
 * edged in `warning` (on its swatch too); a counter part takes its dashed outline instead of any
 * other edge.
 */
function lookOf(slice: RingSlice, direction: CapitalDirection): SliceLook {
  const counterOr = (edge: Edge) => (slice.isCounter ? COUNTER_EDGE[direction] : edge);
  if (slice.isUnclassified)
    return {
      fill: 'var(--color-warning-tint)',
      edge: counterOr(WARNING_EDGE),
      swatchEdge: WARNING_EDGE,
    };
  const fill = flowTone(direction, slice.isOther ? null : slice.tone);
  return { fill, edge: counterOr(NO_EDGE), swatchEdge: NO_EDGE };
}

/** A share in whole percents, a sliver never read as nothing: "94%", "<1%". */
export function percent(share: number): string {
  const value = share * 100;
  return value > 0 && value < 1 ? '<1%' : `${Math.round(value)}%`;
}

type Money = (minor: number) => string;

/** A part's own name: the last step of "Group › Category". */
export function ownName(label: string): string {
  return label.split(' › ').at(-1) ?? label;
}

interface SliceMarkProps {
  slice: RingSlice;
  direction: CapitalDirection;
  isDimmed: boolean;
  onPoint: (isPointing: boolean) => void;
}

/** One slice, in its look (see `lookOf`). */
function SliceMark({ slice, direction, isDimmed, onPoint }: SliceMarkProps) {
  const { fill, edge } = lookOf(slice, direction);
  const common = {
    className: `transition-opacity ${edge.className}`,
    style: { fill },
    opacity: isDimmed ? 0.25 : 1,
    strokeWidth: edge.width,
    strokeDasharray: edge.dashes,
    onMouseEnter: () => onPoint(true),
    onMouseLeave: () => onPoint(false),
  };
  if (slice.share >= WHOLE)
    return <circle cx={RING.size / 2} cy={RING.size / 2} r={RING.outer} {...common} />;
  return (
    <path
      d={ringArcPath(slice.start + SLICE_GAP / 2, slice.end - SLICE_GAP / 2, RING)}
      {...common}
    />
  );
}

interface DonutRingProps {
  slices: RingSlice[];
  /** Which way its money moved: the tones it is drawn in. */
  direction: CapitalDirection;
  /** Each part's change against the Comparison period, in its row; null when not compared. */
  changes: RingChanges | null;
  /** In the hole, opening every Transaction in the ring. */
  total: LinkedTotal;
  money: Money;
  /** An amount without its Currency, for the large ring's list. */
  bareMoney: Money;
  /** Half the Card's width, its list by own names. */
  isLarge?: boolean;
  /** What the hole names its total: "Total" unless said ("Spent"). */
  totalLabel?: string;
}

export function DonutRing({
  slices,
  direction,
  changes,
  total,
  money,
  bareMoney,
  isLarge = false,
  totalLabel = 'Total',
}: DonutRingProps) {
  const [active, setActive] = useState<number | null>(null);
  const holeId = useId();
  const shown = active === null ? null : slices[active];
  const point = (index: number) => (isPointing: boolean) =>
    setActive((current) => (isPointing ? index : current === index ? null : current));

  return (
    <figure className={RING_LAYOUT_CLASS}>
      <div
        data-testid="ring"
        className={`relative mx-auto shrink-0 ${isLarge ? RING_LARGE_CLASS : RING_SIZE_CLASS}`}
      >
        <svg viewBox={`0 0 ${RING.size} ${RING.size}`} className="h-full w-full" aria-hidden>
          {/* The hole: a whole-ring circle would otherwise fill it. */}
          <mask id={holeId}>
            <rect width={RING.size} height={RING.size} fill="white" />
            <circle cx={RING.size / 2} cy={RING.size / 2} r={RING.inner} fill="black" />
          </mask>
          <g mask={`url(#${holeId})`}>
            {slices.map((slice, i) => (
              <SliceMark
                key={slice.label}
                slice={slice}
                direction={direction}
                isDimmed={active !== null && active !== i}
                onPoint={point(i)}
              />
            ))}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {shown ? (
            <span className="flex flex-col items-center" aria-hidden>
              <span className="max-w-24 truncate text-xs text-muted">
                {isLarge ? ownName(shown.label) : shown.label}
              </span>
              <span
                className={`font-display tracking-tight tabular-nums ${isLarge ? 'text-2xl' : 'text-lg'}`}
              >
                {money(shown.value)}
              </span>
              <span className="text-xs text-muted">{percent(shown.share)}</span>
            </span>
          ) : (
            // The total opens the Card's grand total: every Transaction in the ring.
            <Link
              href={total.href}
              className={`pointer-events-auto flex flex-col items-center rounded-md px-2 ${ROW_LINK_CLASS}`}
            >
              <span className="text-xs text-muted">{totalLabel}</span>
              <span
                className={`font-display tracking-tight tabular-nums ${isLarge ? 'text-2xl' : 'text-lg'}`}
              >
                {money(total.value ?? 0)}
              </span>
            </Link>
          )}
        </div>
      </div>
      <ul data-testid="ring-list" className={RING_LIST_CLASS}>
        {slices.map((slice, i) => (
          <li
            key={slice.label}
            onMouseEnter={() => point(i)(true)}
            onMouseLeave={() => point(i)(false)}
          >
            <LegendRow
              slice={slice}
              direction={direction}
              change={changes?.parts[slice.label]}
              money={isLarge ? bareMoney : money}
              isActive={active === i}
              isPlain={isLarge}
              onFocus={point(i)}
            />
          </li>
        ))}
        {changes && <GoneRow gone={changes.gone} />}
      </ul>
    </figure>
  );
}

interface LegendRowProps {
  slice: RingSlice;
  direction: CapitalDirection;
  /** Against the Comparison period; undefined when not compared. */
  change: AmountChange | undefined;
  money: Money;
  isActive: boolean;
  /** By its own name, the full name in its accessible name and tooltip. */
  isPlain: boolean;
  onFocus: (isFocused: boolean) => void;
}

/**
 * A part's swatch, name, signed amount, its change when compared, and share; a link to its Transactions when it has one.
 */
function LegendRow({
  slice,
  direction,
  change,
  money,
  isActive,
  isPlain,
  onFocus,
}: LegendRowProps) {
  const fmt = useFormatter();
  const { fill, swatchEdge } = lookOf(slice, direction);
  const fullName = isPlain
    ? `${slice.label} ${money(slice.value)} ${percent(slice.share)}${spokenChange(change, fmt)}`
    : undefined;
  const row = (
    <span
      title={isPlain ? slice.label : undefined}
      aria-label={slice.href ? undefined : fullName}
      className={`grid ${change ? 'grid-cols-[auto_1fr_auto_auto_auto]' : 'grid-cols-[auto_1fr_auto_auto]'} items-center gap-2 rounded-md px-2 py-1.5 text-sm pointer-coarse:py-3 ${isActive ? 'bg-sunken' : ''}`}
    >
      {/* An SVG dot, so it takes the slice's own look, edge included. */}
      <svg viewBox="0 0 10 10" className="h-2.5 w-2.5" aria-hidden>
        {/* An edged dot shrinks by half its edge, so the edge stays inside the box. */}
        <circle
          cx={SWATCH_RADIUS}
          cy={SWATCH_RADIUS}
          r={SWATCH_RADIUS - swatchEdge.width / 2}
          className={swatchEdge.className}
          style={{ fill }}
          strokeWidth={swatchEdge.width}
        />
      </svg>
      <span className="truncate">{isPlain ? ownName(slice.label) : slice.label}</span>
      <span className={`tabular-nums ${isPlain ? '' : 'text-muted'}`}>{money(slice.value)}</span>
      {change && <RowChange change={change} />}
      <span className={`w-9 text-right tabular-nums ${isPlain ? 'text-muted' : ''}`}>
        {percent(slice.share)}
      </span>
    </span>
  );
  if (!slice.href) return row;
  return (
    <Link
      href={slice.href}
      className="block"
      aria-label={fullName}
      onFocus={() => onFocus(true)}
      onBlur={() => onFocus(false)}
    >
      {row}
    </Link>
  );
}
