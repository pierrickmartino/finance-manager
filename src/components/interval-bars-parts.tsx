'use client';

import { useState, type KeyboardEvent } from 'react';
import { nextBar } from '@/lib/reporting/next-bar';

/**
 * What the Categories, Payees and Tags pages' bar charts share: the bars as one Tab stop walked with
 * the arrow keys (ADR-0034), and the dashed line naming the plot's top, the bars' only scale.
 */

/** Marks a bar's link, so the arrow keys find the bars among the row's elements. */
const BAR_ATTRIBUTE = 'data-bar';

export interface RovingBars {
  /** On the bars' row: the arrow keys move the focus between them. */
  rowProps: { onKeyDown: (event: KeyboardEvent<HTMLElement>) => void };
  /** On each bar's link: only the current one takes Tab; focusing one makes it current. */
  barProps: (index: number) => {
    [BAR_ATTRIBUTE]: true;
    tabIndex: number;
    onFocusCapture: () => void;
  };
}

/** A row of `count` bar links that takes Tab once, at the bar last focused (the first at the start). */
export function useRovingBars(count: number): RovingBars {
  const [current, setCurrent] = useState(0);
  // The Period may have fewer Intervals than when the bar was picked.
  const at = Math.min(current, Math.max(0, count - 1));
  return {
    rowProps: {
      onKeyDown: (event) => {
        const to = nextBar(event.key, at, count);
        if (to === null) return;
        event.preventDefault();
        setCurrent(to);
        event.currentTarget.querySelectorAll<HTMLElement>(`[${BAR_ATTRIBUTE}]`)[to]?.focus();
      },
    },
    barProps: (index) => ({
      [BAR_ATTRIBUTE]: true,
      tabIndex: index === at ? 0 : -1,
      onFocusCapture: () => setCurrent(index),
    }),
  };
}

/** What a screen reader hears with the bars' figure: how to walk them. */
export const ROVING_BARS_HINT = 'Use the arrow keys to move between Intervals.';

/** A dashed line at the plot's top naming what it stands for, the bars' only scale. */
export function ScaleLine({ label }: { label: string }) {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0">
      <span className="absolute inset-x-0 top-0 border-t border-dashed border-rule" />
      <span className="absolute right-0 bottom-0.5 text-xs text-muted tabular-nums">{label}</span>
    </span>
  );
}
