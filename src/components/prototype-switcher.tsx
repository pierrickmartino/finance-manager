'use client';

/* PROTOTYPE, throwaway: the floating bar that flips a page between `?variant=`s. Not for main. */

import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

export interface PrototypeVariant {
  key: string;
  name: string;
}

const PARAM = 'variant';

/** The variant last shown, put back when a link on the page (a Period, say) drops the parameter. */
let lastVariant: string | null = null;

function showVariant(key: string): void {
  lastVariant = key;
  const url = new URL(window.location.href);
  url.searchParams.set(PARAM, key);
  // Only the drawing changes, so the server isn't asked again (Next syncs useSearchParams).
  window.history.replaceState(null, '', url);
}

/** Whether the arrow keys already mean something where they were pressed. */
function takesArrows(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest('input, textarea, select, [contenteditable], [role="menu"], dialog') !== null
  );
}

export function usePrototypeVariant(variants: readonly PrototypeVariant[]): string {
  const asked = useSearchParams().get(PARAM);
  const isKnown = variants.some(({ key }) => key === asked);
  return process.env.NODE_ENV !== 'production' && isKnown ? asked! : variants[0]!.key;
}

export function PrototypeSwitcher({ variants }: { variants: readonly PrototypeVariant[] }) {
  const isMissing = !useSearchParams().has(PARAM);
  const current = usePrototypeVariant(variants);
  const index = variants.findIndex(({ key }) => key === current);
  const at = (step: number) => variants[(index + step + variants.length) % variants.length]!.key;
  const previous = at(-1);
  const next = at(1);

  useEffect(() => {
    if (isMissing && lastVariant) showVariant(lastVariant);
  }, [isMissing]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (takesArrows(event.target)) return;
      if (event.key === 'ArrowLeft') showVariant(previous);
      if (event.key === 'ArrowRight') showVariant(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previous, next]);

  if (process.env.NODE_ENV === 'production') return null;
  const arrowClass = 'min-h-10 min-w-10 rounded-full text-lg';
  return (
    <div
      data-testid="prototype-switcher"
      className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-ink px-1 text-sm font-medium whitespace-nowrap text-surface shadow-lg sm:bottom-6"
    >
      <button
        type="button"
        aria-label="Previous variant"
        className={arrowClass}
        onClick={() => showVariant(previous)}
      >
        ‹
      </button>
      <span aria-live="polite" className="min-w-40 text-center">
        {current} ({variants[index]!.name})
      </span>
      <button
        type="button"
        aria-label="Next variant"
        className={arrowClass}
        onClick={() => showVariant(next)}
      >
        ›
      </button>
    </div>
  );
}
