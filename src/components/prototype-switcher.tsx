'use client';

/*
 * PROTOTYPE — throwaway. A floating bar that flips between UI variants of a page through its
 * `?variant=` search param (← / → keys too). Never shown in a production build.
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
  /** Remembers the last variant here, so a page opened without `?variant=` comes back to it. */
  storageKey: string;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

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
      try {
        localStorage.setItem(storageKey, key);
      } catch {}
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams, storageKey],
  );

  // Opened without a variant (e.g. from the list): restore the last one picked.
  useEffect(() => {
    if (searchParams.get('variant')) {
      try {
        localStorage.setItem(storageKey, current);
      } catch {}
      return;
    }
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(storageKey);
    } catch {}
    if (saved && saved !== current && variants.some((variant) => variant.key === saved)) go(saved);
  }, [current, go, searchParams, storageKey, variants]);

  const step = useCallback(
    (by: number) => {
      const target = variants[(index + by + variants.length) % variants.length];
      if (target) go(target.key);
    },
    [go, index, variants],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || isTyping(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (event.key === 'ArrowLeft') step(-1);
      else if (event.key === 'ArrowRight') step(1);
      else return;
      event.preventDefault();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [step]);

  if (process.env.NODE_ENV === 'production') return null;
  const variant = variants[index] ?? { key: current, name: '?' };
  return (
    <div className="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-1 rounded-full bg-yellow-300 px-2 py-1.5 font-mono text-xs text-black shadow-[0_6px_24px_rgba(0,0,0,0.6)] ring-2 ring-black">
      <button
        type="button"
        onClick={() => step(-1)}
        className="rounded-full px-2 py-0.5 hover:bg-black/10"
        aria-label="Previous variant"
      >
        ←
      </button>
      <span className="px-2 whitespace-nowrap">
        PROTOTYPE {variant.key} ({variant.name}) · {index + 1}/{variants.length}
      </span>
      <button
        type="button"
        onClick={() => step(1)}
        className="rounded-full px-2 py-0.5 hover:bg-black/10"
        aria-label="Next variant"
      >
        →
      </button>
    </div>
  );
}
