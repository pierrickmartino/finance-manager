'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect } from 'react';

/** PROTOTYPE, throwaway: the floating bar that flips a page's `?variant=`. Never in production. */

export interface PrototypeVariant {
  /** The `variant` parameter; empty for the page as it is today. */
  key: string;
  name: string;
}

/** Elements that use the arrow keys themselves. */
const OWN_ARROWS = 'input, textarea, select, table, [contenteditable], [role="slider"]';

interface PrototypeSwitcherProps {
  variants: readonly PrototypeVariant[];
  current: string;
}

export function PrototypeSwitcher({ variants, current }: PrototypeSwitcherProps) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const at = Math.max(
    0,
    variants.findIndex((variant) => variant.key === current),
  );

  const step = useCallback(
    (by: number) => {
      const next = variants[(at + by + variants.length) % variants.length]!;
      const params = new URLSearchParams(search);
      if (next.key) params.set('variant', next.key);
      else params.delete('variant');
      router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false });
    },
    [at, pathname, router, search, variants],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest(OWN_ARROWS)) return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  if (process.env.NODE_ENV === 'production') return null;
  const shown = variants[at]!;
  const arrow = 'grid size-8 place-items-center rounded-full hover:bg-paper/15';
  return (
    <div
      role="group"
      aria-label="Prototype variant"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-ink p-1 text-sm font-medium whitespace-nowrap text-paper shadow-2xl"
    >
      <button
        type="button"
        aria-label="Previous variant"
        className={arrow}
        onClick={() => step(-1)}
      >
        ←
      </button>
      <span className="min-w-36 text-center" aria-live="polite">
        {shown.key ? `${shown.key} (${shown.name})` : shown.name}
      </span>
      <button type="button" aria-label="Next variant" className={arrow} onClick={() => step(1)}>
        →
      </button>
    </div>
  );
}
