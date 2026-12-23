'use client';

import { AnimatePresence, MotionConfig, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import {
  startTransition,
  useOptimistic,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { isPlainClick } from '@/components/period-segments';
import { CARD_CLASS, GROUP_LABEL_CLASS } from '@/components/surface';
import { intervalName } from '@/lib/reporting/interval-scale';
import { tagsHref, type TagsPageLocation } from '@/lib/tags/location';
import { TagLane } from './tag-lane';
import { LANE_GRID_CLASS, LANE_ROW_ATTRIBUTE, TRACK_CELL_CLASS } from './lane-grid';
import { monthAt, type Timeline, type TimelineMonth } from './timeline';

const SPRING = { type: 'spring', stiffness: 260, damping: 32 } as const;
const STILL = { duration: 0 } as const;

interface TagTimelineProps {
  timeline: Timeline;
  /** The page as it stands, its `tagId` the open Tag's. */
  location: TagsPageLocation;
  /** The Period's name, over the totals. */
  periodLabel: string;
  /** The open Tag's detail, which unfolds under its lane. */
  detail: ReactNode;
}

/**
 * The Tags on one time axis, a lane each: when each one was, beside its Tag total. Pointing along
 * the lanes, or moving the axis' slider, reads one month across all of them. A lane links to its
 * Tag, which unfolds in place; an open one links back to none.
 */
export function TagTimeline({ timeline, location, periodLabel, detail }: TagTimelineProps) {
  const { months, columns, lanes } = timeline;
  const router = useRouter();
  const isReduced = useReducedMotion();
  const axis = useRef<HTMLDivElement>(null);
  // What was clicked shows as open at once, before its detail has been read.
  const [openId, setOpenId] = useOptimistic(location.tagId);
  const [readKey, setReadKey] = useState<string | null>(null);
  // Another Period may not hold the month read.
  const month = months.find(({ key }) => key === readKey);

  const linkTo = (tagId: string | undefined) => {
    const href = tagsHref({ ...location, tagId });
    return {
      href,
      onClick: (event: MouseEvent) => {
        if (!isPlainClick(event)) return;
        event.preventDefault();
        startTransition(() => {
          setOpenId(tagId);
          router.push(href, { scroll: false });
        });
      },
    };
  };
  const onPoint = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !axis.current) return;
    if (!(event.target as Element).closest(`[${LANE_ROW_ATTRIBUTE}]`)) return setReadKey(null);
    const { left, width } = axis.current.getBoundingClientRect();
    setReadKey(monthAt(months, columns, (event.clientX - left) / width)?.key ?? null);
  };

  return (
    // Every movement below takes this transition, so reduced motion stills them all.
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <div className={CARD_CLASS}>
        <div className={`${LANE_GRID_CLASS} border-b border-rule px-4 py-2 ${GROUP_LABEL_CLASS}`}>
          <span>Tag</span>
          <div ref={axis} className={`${TRACK_CELL_CLASS} relative h-5`}>
            {months.length > 0 && <Axis timeline={timeline} month={month} onRead={setReadKey} />}
          </div>
          <span className="text-right">{month ? intervalName(month) : periodLabel}</span>
        </div>
        <ul aria-label="Tags" onPointerMove={onPoint} onPointerLeave={() => setReadKey(null)}>
          <AnimatePresence initial={false}>
            {lanes.map((lane) => {
              const isOpen = lane.id === openId;
              return (
                <TagLane
                  key={lane.id}
                  lane={lane}
                  timeline={timeline}
                  month={month}
                  isOpen={isOpen}
                  link={linkTo(isOpen ? undefined : lane.id)}
                >
                  {isOpen && lane.id === location.tagId ? detail : null}
                </TagLane>
              );
            })}
          </AnimatePresence>
        </ul>
      </div>
    </MotionConfig>
  );
}

interface AxisProps {
  timeline: Timeline;
  month: TimelineMonth | undefined;
  onRead: (key: string | null) => void;
}

/** The months' axis: its names, the month read on a plate, and the slider that picks it. */
function Axis({ timeline: { months, columns, ticks }, month, onRead }: AxisProps) {
  const fmt = useFormatter();
  const last = months.length - 1;
  const at = month ? months.indexOf(month) : last;
  return (
    <div className="absolute inset-0 rounded-md has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-ink">
      {ticks.map(({ column, periodKey }) => (
        <span
          key={periodKey}
          aria-hidden
          className="absolute top-0.5 border-l border-rule-strong pl-1 whitespace-nowrap tabular-nums"
          style={{ left: `${(column / columns) * 100}%` }}
        >
          {fmt.period(periodKey)}
        </span>
      ))}
      {month && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md bg-ink px-1.5 py-0.5 whitespace-nowrap text-on-ink tabular-nums"
          style={{ left: `${((at + 0.5) / columns) * 100}%` }}
        >
          {intervalName(month)}
        </span>
      )}
      <input
        type="range"
        aria-label="Read one month across the Tags"
        aria-valuetext={month ? intervalName(month) : 'The whole Period'}
        min={0}
        max={last}
        value={at}
        onChange={(event) => onRead(months[Number(event.target.value)]!.key)}
        onKeyDown={(event) => event.key === 'Escape' && onRead(null)}
        onBlur={() => onRead(null)}
        className="absolute inset-y-0 left-0 m-0 cursor-ew-resize opacity-0 pointer-coarse:-inset-y-3 pointer-coarse:h-11"
        style={{ width: `${(months.length / columns) * 100}%` }}
      />
    </div>
  );
}
