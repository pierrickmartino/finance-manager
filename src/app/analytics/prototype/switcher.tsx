'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { VARIANTS } from './variants';

/** Where an arrow key already means something: a field, or a variant's own slider. */
const KEEPS_ARROWS = 'input, textarea, select, [contenteditable], [role="slider"], dialog';

const STEP_CLASS =
  'grid size-9 place-items-center rounded-full text-lg text-paper hover:bg-paper/10 focus-visible:outline-paper';

/** PROTOTYPE, throwaway. The floating bar that flips between variants; `←` and `→` do too. */
export function PrototypeSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const key = params.get('variant') ?? '';
  const index = Math.max(
    0,
    VARIANTS.findIndex((variant) => variant.key === key),
  );
  const step = useCallback(
    (by: number) => {
      const next = VARIANTS[(index + by + VARIANTS.length) % VARIANTS.length]!;
      const query = new URLSearchParams(params);
      if (next.key) query.set('variant', next.key);
      else query.delete('variant');
      const search = query.toString();
      router.replace(search ? `${pathname}?${search}` : pathname);
    },
    [index, params, pathname, router],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest(KEEPS_ARROWS)) return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  const current = VARIANTS[index]!;
  return (
    <nav
      aria-label="Prototype variants"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-ink p-1 text-paper shadow-2xl"
    >
      <button
        type="button"
        aria-label="Previous variant"
        className={STEP_CLASS}
        onClick={() => step(-1)}
      >
        ←
      </button>
      <p aria-live="polite" className="min-w-56 text-center text-sm font-medium whitespace-nowrap">
        {current.key && `${current.key} · `}
        {current.name}
      </p>
      <button
        type="button"
        aria-label="Next variant"
        className={STEP_CLASS}
        onClick={() => step(1)}
      >
        →
      </button>
    </nav>
  );
}
