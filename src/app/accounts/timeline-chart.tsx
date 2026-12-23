'use client';

import { motion } from 'motion/react';
import { useRef, type PointerEvent } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import type { GroupColor } from './accounts-timeline';
import { Playhead } from './playhead';
import { datePositions, nearestIndex, stackOf, type LineGroup } from './timeline';

/** The plot's own units, stretched to its box; lines keep their width (`non-scaling-stroke`). */
const VIEW = 100;
const PADDING = 4;
const FILL_OPACITY = { owned: 0.55, owed: 0.25 } as const;

/** Which date a handle holds: the one shown, or the one it is compared with. */
export type Handle = 'from' | 'to';

interface TimelineChartProps {
  dates: readonly string[];
  groups: readonly LineGroup[];
  colorOf: GroupColor;
  /** The one group drawn; null for all of them. */
  solo: string | null;
  from: number;
  to: number;
  onMove: (handle: Handle, index: number) => void;
  /** The pointer or the focus is on it: a handle may move next. */
  onReach: () => void;
}

/**
 * The total's history: each group's part stacked up from zero (what is owned) and down from it
 * (what is owed), the net drawn over them in `ink`, the stretch between the two handles lit. A
 * press anywhere brings the nearer handle there and drags it. The marks are decorative: the
 * handles say their dates, and the total and the list say the amounts.
 */
export function TimelineChart(props: TimelineChartProps) {
  const { dates, groups, colorOf, solo, from, to, onMove, onReach } = props;
  const fmt = useFormatter();
  const plot = useRef<HTMLDivElement>(null);
  const dragged = useRef<Handle | null>(null);
  const stack = stackOf(groups, dates.length, (group) => solo !== null && group.name !== solo);
  const positions = datePositions(dates);
  const x = (index: number) => positions[index]! * VIEW;
  const y = (minor: number) =>
    PADDING + ((stack.high - minor) / (stack.high - stack.low || 1)) * (VIEW - 2 * PADDING);
  const spots = (amounts: readonly number[]) =>
    amounts.map((minor, index) => `${x(index).toFixed(2)},${y(minor).toFixed(2)}`);
  const areaOf = (inner: readonly number[], outer: readonly number[]) =>
    `M${[...spots(outer), ...spots(inner).reverse()].join('L')}Z`;

  const indexAt = (event: PointerEvent) => {
    const box = plot.current!.getBoundingClientRect();
    return nearestIndex(positions, (event.clientX - box.left) / box.width);
  };
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const index = indexAt(event);
    dragged.current = Math.abs(x(index) - x(from)) < Math.abs(x(index) - x(to)) ? 'from' : 'to';
    plot.current!.setPointerCapture(event.pointerId);
    onMove(dragged.current, index);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (dragged.current) onMove(dragged.current, indexAt(event));
  };
  const onRelease = () => {
    dragged.current = null;
  };

  const yearEnds = dates.flatMap((date, index) => (date.endsWith('-12-31') ? [index] : []));
  return (
    <div className="select-none">
      <div
        ref={plot}
        data-testid="accounts-timeline"
        onPointerEnter={onReach}
        onFocus={onReach}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onRelease}
        onPointerCancel={onRelease}
        className="relative h-56 cursor-ew-resize touch-pan-y border-y border-rule sm:h-72"
      >
        <svg
          aria-hidden
          viewBox={`0 0 ${VIEW} ${VIEW}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
        >
          {yearEnds.map((index) => (
            <line
              key={dates[index]}
              x1={x(index)}
              x2={x(index)}
              y1={0}
              y2={VIEW}
              vectorEffect="non-scaling-stroke"
              className="stroke-rule"
            />
          ))}
          {stack.bands.map(({ group, side, inner, outer }) => (
            <motion.path
              key={`${group}-${side}`}
              initial={false}
              animate={{ d: areaOf(inner, outer) }}
              fill={colorOf(groups.find(({ name }) => name === group)!)}
              fillOpacity={FILL_OPACITY[side]}
            />
          ))}
          <motion.line
            x1={0}
            x2={VIEW}
            initial={false}
            animate={{ y1: y(0), y2: y(0) }}
            vectorEffect="non-scaling-stroke"
            className="stroke-rule-strong"
          />
          <motion.path
            initial={false}
            animate={{ d: `M${spots(stack.net).join('L')}` }}
            fill="none"
            vectorEffect="non-scaling-stroke"
            className="stroke-ink stroke-2"
          />
        </svg>
        {/* What lies outside the compared stretch steps back. */}
        <Shade side="left" width={x(from)} />
        <Shade side="right" width={VIEW - x(to)} />
        <Playhead
          label="Compare from"
          dates={dates}
          index={from}
          left={x(from)}
          top={y(stack.net[from]!)}
          onMove={(index) => onMove('from', index)}
        />
        <Playhead
          label="Balances at"
          isMain
          dates={dates}
          index={to}
          left={x(to)}
          top={y(stack.net[to]!)}
          onMove={(index) => onMove('to', index)}
        />
      </div>
      <div aria-hidden className="flex justify-between pt-1 text-xs text-muted tabular-nums">
        <span>{fmt.date(dates[0]!)}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

function Shade({ side, width }: { side: 'left' | 'right'; width: number }) {
  return (
    <motion.div
      aria-hidden
      initial={false}
      animate={{ width: `${width}%` }}
      className={`pointer-events-none absolute inset-y-0 bg-paper/65 ${side === 'left' ? 'left-0' : 'right-0'}`}
    />
  );
}
