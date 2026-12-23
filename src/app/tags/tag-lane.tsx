'use client';

import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { RollingAmount } from '@/components/rolling-amount';
import { LIST_ITEM_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import { transactionCountLabel } from '@/lib/text';
import { LANE_GRID_CLASS, LANE_ROW_ATTRIBUTE, TRACK_CELL_CLASS } from './lane-grid';
import type { Lane, LaneBar, Timeline, TimelineMonth } from './timeline';

interface TagLaneProps {
  lane: Lane;
  timeline: Timeline;
  /** The month being read, when one is. */
  month: TimelineMonth | undefined;
  isOpen: boolean;
  /** Opens the Tag, or closes it once open. */
  link: { href: string; onClick: (event: MouseEvent) => void };
  /** The Tag's detail, once it is open and read. */
  children: ReactNode;
}

/** Brings an opened lane into view, moving the page no more than it takes. */
function reveal(lane: HTMLElement | null) {
  if (!lane) return;
  const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  lane.scrollIntoView({
    block: lane.offsetHeight > window.innerHeight ? 'start' : 'nearest',
    behavior: isStill ? 'instant' : 'smooth',
  });
}

/**
 * One Tag on the timeline: its name, its net by month and its Tag total, or its net in the month
 * being read. The whole row is the link. A Tag with no total may be idle or have every amount left
 * out: "Nothing counted" is true of both, and its detail tells them apart.
 */
export function TagLane({ lane, timeline, month, isOpen, link, children }: TagLaneProps) {
  const ref = useRef<HTMLLIElement>(null);
  const descriptionId = `tag-count-${lane.id}`;
  const readBar = month && lane.bars.find(({ key }) => key === month.key);
  const isQuiet = month !== undefined && !readBar;

  // Open as the page arrives (a way back from a Drill-down, a Tag just added).
  const wasOpenAtFirst = useRef(isOpen);
  useEffect(() => {
    if (wasOpenAtFirst.current) reveal(ref.current);
  }, []);

  return (
    <motion.li
      ref={ref}
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="scroll-mt-20 border-b border-rule last:border-b-0 md:scroll-mt-4"
    >
      <div
        {...{ [LANE_ROW_ATTRIBUTE]: true }}
        className={`${LANE_GRID_CLASS} relative px-4 py-2 ${LIST_ITEM_CLASS[isOpen ? 'selected' : 'idle']}`}
      >
        <h2 className="min-w-0 truncate text-sm font-medium">
          <Link
            {...link}
            scroll={false}
            aria-expanded={isOpen}
            aria-describedby={descriptionId}
            className={`transition-colors after:absolute after:inset-0 ${isQuiet ? 'text-muted' : ''}`}
          >
            {lane.name}
          </Link>
        </h2>
        <LaneTrack lane={lane} timeline={timeline} month={month} />
        <LaneAmount lane={lane} month={month} readBar={readBar} />
        <span id={descriptionId} hidden>
          {`${transactionCountLabel(lane.transactionCount)} counted in the Period`}
        </span>
      </div>
      <AnimatePresence initial={false}>
        {children && <Unfold onOpened={() => reveal(ref.current)}>{children}</Unfold>}
      </AnimatePresence>
    </motion.li>
  );
}

type LaneTrackProps = Pick<TagLaneProps, 'lane' | 'timeline' | 'month'>;

/** The Tag's months, rising out of its zero line. Decorative: the amount and the detail say them. */
function LaneTrack({ lane, timeline, month }: LaneTrackProps) {
  const { columns, ticks } = timeline;
  const percent = (column: number) => (column / columns) * 100;
  const [first, last] = [lane.bars[0], lane.bars.at(-1)];
  return (
    <div aria-hidden className={`${TRACK_CELL_CLASS} pointer-events-none relative h-9`}>
      {ticks.map(({ column }) => (
        <span
          key={column}
          className="absolute inset-y-0 w-px bg-rule"
          style={{ left: `${percent(column)}%` }}
        />
      ))}
      {first && last && (
        <motion.span
          className="absolute h-px origin-left bg-rule-strong"
          style={{
            top: `${lane.zero}%`,
            left: `${percent(first.column)}%`,
            width: `${percent(last.column + 1 - first.column)}%`,
          }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
        />
      )}
      {lane.bars.map((bar) => (
        <motion.span
          key={bar.key}
          className={`absolute transition-[background-color,opacity] duration-150 ${barClassOf(bar, month)}`}
          style={{
            left: `${percent(bar.column)}%`,
            width: `max(2px, calc(${percent(1)}% - 1px))`,
            ...(bar.valueMinor <= 0 ? { bottom: `${100 - lane.zero}%` } : { top: `${lane.zero}%` }),
          }}
          initial={{ height: '0%' }}
          animate={{ height: `${bar.height}%` }}
        />
      ))}
    </div>
  );
}

function barClassOf({ key, valueMinor }: LaneBar, month: TimelineMonth | undefined): string {
  const shape = `min-h-0.5 ${valueMinor <= 0 ? 'rounded-t-sm' : 'rounded-b-sm'}`;
  if (key === month?.key) return `${shape} bg-accent`;
  return `${shape} bg-ink-soft ${month ? 'opacity-30' : ''}`;
}

interface LaneAmountProps {
  lane: Lane;
  month: TimelineMonth | undefined;
  readBar: LaneBar | undefined;
}

/** The Tag total, or the net of the month being read, its digits rolling from one to the other. */
function LaneAmount({ lane, month, readBar }: LaneAmountProps) {
  const fmt = useFormatter();
  const minor = month ? readBar?.valueMinor : lane.totalMinor;
  const isNothing = minor === null || minor === undefined;
  return (
    <span className={`text-right text-sm tabular-nums ${isNothing ? 'text-muted' : ''}`}>
      {isNothing ? (
        month ? (
          '—'
        ) : (
          'Nothing counted'
        )
      ) : (
        <RollingAmount text={fmt.amount(minor, { currency: BASE_CURRENCY })} />
      )}
    </span>
  );
}

/** What opens under a lane: clipped only while it moves, so a menu inside it can reach out. */
function Unfold({ onOpened, children }: { onOpened: () => void; children: ReactNode }) {
  const [isMoving, setIsMoving] = useState(false);
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      onAnimationStart={() => setIsMoving(true)}
      onAnimationComplete={() => {
        setIsMoving(false);
        onOpened();
      }}
      className={isMoving ? 'overflow-hidden' : ''}
    >
      {children}
    </motion.div>
  );
}
