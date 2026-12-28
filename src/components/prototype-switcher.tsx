'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';

/** PROTOTYPE, throwaway: the floating bar that flips a page between variants (`?variant=`). */

interface PrototypeVariant {
  key: string;
  name: string;
}

const PARAM = 'variant';

/** The variant the URL names, the first when it names none. */
export function usePrototypeVariant(variants: readonly PrototypeVariant[]): string {
  const asked = useSearchParams().get(PARAM);
  return variants.find(({ key }) => key === asked)?.key ?? variants[0]!.key;
}

/** Changes the URL alone: nothing is fetched again. */
function showVariant(key: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set(PARAM, key);
  window.history.replaceState(null, '', url);
}

interface PrototypeSwitcherProps {
  variants: readonly PrototypeVariant[];
  current: string;
  note?: string;
}

export function PrototypeSwitcher({ variants, current, note }: PrototypeSwitcherProps) {
  const index = variants.findIndex(({ key }) => key === current);
  const step = useCallback(
    (by: number) => showVariant(variants[(index + by + variants.length) % variants.length]!.key),
    [variants, index],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
      // The page's own controls (fields, the bars, the Period) keep their arrow keys.
      const focused = document.activeElement;
      const isOwn = focused?.closest('[data-prototype-switcher]');
      if (focused && focused !== document.body && !isOwn) return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step]);

  if (process.env.NODE_ENV === 'production' || typeof document === 'undefined') return null;
  const buttonClass = 'flex size-8 items-center justify-center rounded-full hover:bg-ink-hover';
  return createPortal(
    <div
      data-prototype-switcher
      className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink p-1 text-sm font-medium whitespace-nowrap text-paper shadow-xl"
    >
      <button
        type="button"
        aria-label="Previous variant"
        className={buttonClass}
        onClick={() => step(-1)}
      >
        ‹
      </button>
      <span aria-live="polite">
        {current} ({variants[index]!.name}){note && `, ${note}`}
      </span>
      <button
        type="button"
        aria-label="Next variant"
        className={buttonClass}
        onClick={() => step(1)}
      >
        ›
      </button>
    </div>,
    document.body,
  );
}
