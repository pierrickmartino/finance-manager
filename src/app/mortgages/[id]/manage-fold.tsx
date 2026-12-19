'use client';

import { useRef, useState, type ReactNode } from 'react';
import { SMALL_BUTTON_CLASS } from '@/components/surface';

interface ManageFoldProps {
  /** Open on arrival: a Mortgage naming no Real Estate yet needs one chosen here. */
  isOpenAtFirst: boolean;
  children: ReactNode;
}

/**
 * The Mortgage page's folded forms at its foot. Opening them scrolls them into view, since at the
 * foot of a long page they would otherwise open below the window and look as if nothing happened.
 */
export function ManageFold({ isOpenAtFirst, children }: ManageFoldProps) {
  const ref = useRef<HTMLDetailsElement>(null);
  // Read once: later renders (after a form saves) must not close what the user opened.
  const [initiallyOpen] = useState(isOpenAtFirst);
  // Opening on arrival fires a toggle too: only the user's own opening scrolls.
  const isArrival = useRef(initiallyOpen);

  const onToggle = () => {
    const details = ref.current;
    if (isArrival.current) {
      isArrival.current = false;
      return;
    }
    if (!details?.open) return;
    const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    details.scrollIntoView({ block: 'start', behavior: isReduced ? 'auto' : 'smooth' });
  };

  return (
    <details
      ref={ref}
      id="manage"
      open={initiallyOpen}
      onToggle={onToggle}
      className="group scroll-mt-4 border-t border-rule pt-4"
    >
      <summary
        className={`${SMALL_BUTTON_CLASS} inline-block cursor-pointer list-none group-open:bg-sunken`}
      >
        Manage this Mortgage
      </summary>
      {children}
    </details>
  );
}
