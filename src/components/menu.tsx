'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { GLASS_CLASS } from './surface';

const SOLID_PANEL_CLASS = 'border border-ink/12 bg-surface';

interface MenuProps {
  /** What the toggle shows. */
  trigger: ReactNode;
  /** The toggle's accessible name, when `trigger` is only a symbol. */
  label?: string;
  triggerClassName: string;
  /**
   * A solid `surface` panel instead of glass, for a Menu inside a glass container whose panel
   * opens over what lies beyond it: the container's blur is the panel's backdrop, so a glass
   * panel would show that content through it, unblurred.
   */
  isSolid?: boolean;
  children: ReactNode;
}

/**
 * A disclosure that drops a panel under its toggle. It closes on a click outside it or on
 * Escape; it stays open after a form inside it is submitted, so its error shows there.
 */
export function Menu({ trigger, label, triggerClassName, isSolid = false, children }: MenuProps) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function close(event: Event) {
      const details = ref.current;
      if (!details?.open) return;
      const isEscape = event instanceof KeyboardEvent && event.key === 'Escape';
      const isOutside = event.type === 'pointerdown' && !details.contains(event.target as Node);
      if (isEscape || isOutside) details.open = false;
    }
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, []);

  return (
    <details ref={ref} className="relative">
      <summary aria-label={label} className={`cursor-pointer list-none ${triggerClassName}`}>
        {trigger}
      </summary>
      <div
        className={`absolute right-0 z-10 mt-1 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-xl ${isSolid ? SOLID_PANEL_CLASS : GLASS_CLASS} p-3 shadow-lg`}
      >
        {children}
      </div>
    </details>
  );
}
