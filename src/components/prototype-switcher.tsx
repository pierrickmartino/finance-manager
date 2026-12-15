'use client';

/**
 * PROTOTYPE, throwaway. A floating bar that flips a page between UI variants kept in its
 * `?variant=` parameter (`.claude/skills/prototype/UI.md`). Hidden in production builds.
 * The last variant picked is remembered for the tab, so a link that drops the parameter (the
 * Period control) lands back on it.
 */

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, type ReactElement } from 'react';

export interface PrototypeVariant {
  key: string;
  name: string;
}

interface PrototypeSwitcherProps {
  variants: readonly PrototypeVariant[];
  current: string;
  /** Where the last pick is kept for the tab. */
  storageKey: string;
}

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

export function PrototypeSwitcher({
  variants,
  current,
  storageKey,
}: PrototypeSwitcherProps): ReactElement | null {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const index = Math.max(
    0,
    variants.findIndex((variant) => variant.key === current),
  );

  const go = useCallback(
    (key: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('variant', key);
      window.sessionStorage.setItem(storageKey, key);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams, storageKey],
  );

  const step = useCallback(
    (by: number) => {
      const next = variants[(index + by + variants.length) % variants.length];
      if (next) go(next.key);
    },
    [go, index, variants],
  );

  useEffect(() => {
    if (searchParams.has('variant')) {
      window.sessionStorage.setItem(storageKey, current);
      return;
    }
    const kept = window.sessionStorage.getItem(storageKey);
    if (kept && kept !== current && variants.some((variant) => variant.key === kept)) go(kept);
  }, [current, go, searchParams, storageKey, variants]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  if (process.env.NODE_ENV === 'production') return null;

  const variant = variants[index];
  if (!variant) return null;
  return (
    <div
      role="toolbar"
      aria-label="Prototype variants"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#ffd60a] p-1 font-mono text-xs text-black shadow-2xl ring-2 ring-black"
    >
      <button
        type="button"
        onClick={() => step(-1)}
        aria-label="Previous variant"
        className="rounded-full px-3 py-1.5 hover:bg-black/10"
      >
        ←
      </button>
      <span className="px-2 whitespace-nowrap">
        <b>{variant.key}</b> ({variant.name}) · {index + 1}/{variants.length}
      </span>
      <button
        type="button"
        onClick={() => step(1)}
        aria-label="Next variant"
        className="rounded-full px-3 py-1.5 hover:bg-black/10"
      >
        →
      </button>
    </div>
  );
}
