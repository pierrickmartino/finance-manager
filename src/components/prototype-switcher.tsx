'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect } from 'react';

/** PROTOTYPE: throwaway. Flips a page between design variants through `?variant=`. */

interface PrototypeSwitcherProps {
  /** Every variant in cycling order; the empty key is the page as it is today. */
  variants: readonly { key: string; name: string }[];
  current: string;
}

/** Whatever uses the arrow keys itself keeps them. */
const OWN_ARROWS =
  'input, textarea, select, [contenteditable], [role="slider"], [role="menu"], dialog, [role="dialog"]';

export function PrototypeSwitcher({ variants, current }: PrototypeSwitcherProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const index = Math.max(
    0,
    variants.findIndex(({ key }) => key === current),
  );

  const step = useCallback(
    (by: number) => {
      const next = variants[(index + by + variants.length) % variants.length]!;
      const query = new URLSearchParams(searchParams);
      if (next.key) query.set('variant', next.key);
      else query.delete('variant');
      router.replace(query.size > 0 ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [index, pathname, router, searchParams, variants],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.target instanceof Element && event.target.closest(OWN_ARROWS)) return;
      event.preventDefault();
      step(event.key === 'ArrowRight' ? 1 : -1);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [step]);

  if (process.env.NODE_ENV === 'production') return null;
  const { key, name } = variants[index]!;
  const arrow = 'grid size-9 place-items-center rounded-full hover:bg-paper/15';
  return (
    <div
      role="group"
      aria-label="Prototype variant"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-ink p-1 text-sm font-medium text-paper shadow-2xl"
    >
      <button
        type="button"
        aria-label="Previous variant"
        onClick={() => step(-1)}
        className={arrow}
      >
        ←
      </button>
      <span aria-live="polite" className="min-w-36 px-1 text-center whitespace-nowrap">
        {key ? `${key} (${name})` : name}
      </span>
      <button type="button" aria-label="Next variant" onClick={() => step(1)} className={arrow}>
        →
      </button>
    </div>
  );
}
