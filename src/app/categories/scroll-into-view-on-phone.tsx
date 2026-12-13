'use client';

import { useEffect, useRef } from 'react';

/** Below `md` the list and the pane stack, the pane under the whole list. */
const STACKED_QUERY = '(max-width: 47.999rem)';

/**
 * Brings the detail pane into view when it opens on a phone: there the pane sits under the whole
 * list, so a tapped group would otherwise seem to do nothing. From `md` the pane stands beside the
 * list and nothing scrolls. It acts when it mounts, which the pane (keyed by group) does once per
 * group opened.
 */
export function ScrollIntoViewOnPhone({ isActive }: { isActive: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!isActive || !window.matchMedia(STACKED_QUERY).matches) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ref.current?.parentElement?.scrollIntoView({
      block: 'start',
      behavior: reduce ? 'auto' : 'smooth',
    });
  }, [isActive]);
  return <span ref={ref} hidden />;
}
