'use client';

import { ROW_LINK_CLASS } from '@/components/surface';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import type { MouseEvent, ReactNode } from 'react';
import { MIN_SLOT, type PlacedNode } from './flow';

interface FlowEntryLink {
  href: string;
  onClick: (event: MouseEvent) => void;
  isCurrent: boolean;
  /** Says the node is pointed at or focused, and when it no longer is. */
  onPoint: (id: string | null) => void;
}

interface FlowEntryProps {
  item: PlacedNode;
  name: string;
  amount: string;
  /** Its share, after its amount. */
  note?: string;
  color: string;
  /** Its bar's left edge, in % of the flow's width. */
  x: number;
  /** Where it unfolds from, for a Category of the open group. */
  unfoldsFrom?: number;
  /** The side of its bar its words stand on. */
  side: 'before' | 'after';
  /** The width its words may take, in % of the flow's. */
  room: number;
  /** Another group is open: its bar steps back. Its words keep their contrast. */
  isDimmed?: boolean;
  /** Ribbons pass behind its words, the open group's strong one among them: all in full ink. */
  isOnRibbon?: boolean;
  /** Its words take a ground of their own, where nothing else leaves them room. */
  hasGround?: boolean;
  /** Where it leads; absent for what is left over and for the shortfall. */
  link?: FlowEntryLink;
}

const SIDE_CLASS = {
  before: 'right-full text-right after:-right-2.5',
  after: 'left-2.5 after:-left-2.5',
} as const;

/** One end of the flow: a bar as tall as its amount, with its name and its amount beside it. */
export function FlowEntry({
  item,
  name,
  amount,
  note,
  color,
  x,
  unfoldsFrom,
  side,
  room,
  isDimmed = false,
  isOnRibbon = false,
  hasGround = false,
  link,
}: FlowEntryProps) {
  const height = Math.max(item.height, MIN_SLOT - 2);
  const place = { left: `${x}%`, top: item.top - (height - item.height) / 2, height };
  const folded = { left: `${unfoldsFrom ?? x}%`, opacity: 0 };
  const words = (
    <>
      <span className="block max-w-full truncate font-medium">{name}</span>
      <span
        className={`block max-w-full truncate text-xs tabular-nums ${isOnRibbon ? 'text-ink' : 'text-muted'}`}
      >
        {amount}
        {note && <span className="hidden sm:inline"> · {note}</span>}
      </span>
    </>
  );
  // `after` covers the slot, bar included, so all of it is the link's target.
  const wordsClass = `absolute inset-y-0 flex flex-col justify-center px-2 text-sm leading-tight after:absolute after:inset-0 ${
    side === 'before' ? 'items-end' : 'items-start'
  } ${SIDE_CLASS[side]}`;
  const tone = link?.isCurrent && !isOnRibbon ? 'text-accent-ink' : '';
  return (
    // As wide as the flow, so its words' room is a share of the flow; only the words take a click.
    <motion.li
      className="pointer-events-none absolute w-full"
      initial={unfoldsFrom === undefined ? false : { ...place, ...folded }}
      animate={{ ...place, opacity: 1 }}
      exit={folded}
    >
      <motion.span
        aria-hidden
        className="absolute left-0 w-2.5 rounded-sm"
        style={{ background: color }}
        initial={false}
        animate={{
          top: (height - item.height) / 2,
          height: item.height,
          opacity: isDimmed ? 0.45 : 1,
        }}
      />
      {link ? (
        <Link
          href={link.href}
          scroll={false}
          onClick={link.onClick}
          aria-current={link.isCurrent ? 'page' : undefined}
          title={name}
          onPointerEnter={() => link.onPoint(item.node!.id)}
          onPointerLeave={() => link.onPoint(null)}
          onFocus={() => link.onPoint(item.node!.id)}
          onBlur={() => link.onPoint(null)}
          className={`pointer-events-auto rounded-md -outline-offset-2 ${ROW_LINK_CLASS} ${wordsClass} ${tone}`}
          style={{ width: `${room}%` }}
        >
          <Words side={side} hasGround={hasGround}>
            {words}
          </Words>
        </Link>
      ) : (
        <span className={wordsClass} style={{ width: `${room}%` }}>
          <Words side={side} hasGround={hasGround}>
            {words}
          </Words>
        </span>
      )}
    </motion.li>
  );
}

interface WordsProps {
  side: string;
  hasGround: boolean;
  children: ReactNode;
}

/**
 * Keyed by side, so words that change sides fade in there rather than jump across their bar. The
 * first ones are there at once, before the page is live.
 */
function Words({ side, hasGround, children }: WordsProps) {
  return (
    <AnimatePresence initial={false}>
      <motion.span
        key={side}
        className={`block max-w-full ${hasGround ? 'rounded-md bg-paper px-1' : ''}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
}
