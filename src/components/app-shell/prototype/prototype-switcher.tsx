'use client';

import { useEffect } from 'react';

interface PrototypeSwitcherProps<Key extends string> {
  variants: Record<Key, string>;
  current: Key;
  onChange: (key: Key) => void;
}

/**
 * PROTOTYPE: throwaway, never in production. Flips between the variants, with ← and → too while
 * nothing on the page holds the focus (the app's charts and tables use the arrows themselves).
 */
export function PrototypeSwitcher<Key extends string>({
  variants,
  current,
  onChange,
}: PrototypeSwitcherProps<Key>) {
  const keys = Object.keys(variants) as Key[];
  const step = (by: number) =>
    onChange(keys[(keys.indexOf(current) + by + keys.length) % keys.length]!);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.target !== document.body) return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const arrow = 'grid size-8 place-items-center rounded-full hover:bg-paper/15';
  return (
    <div
      role="group"
      aria-label="Prototype variants"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-warning p-1 text-sm font-semibold whitespace-nowrap text-paper shadow-2xl"
    >
      <button
        type="button"
        aria-label="Previous variant"
        onClick={() => step(-1)}
        className={arrow}
      >
        ←
      </button>
      <span aria-live="polite" className="min-w-52 text-center">
        {current} · {variants[current]}
      </span>
      <button type="button" aria-label="Next variant" onClick={() => step(1)} className={arrow}>
        →
      </button>
    </div>
  );
}
