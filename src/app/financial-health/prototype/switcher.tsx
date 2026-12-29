'use client';
// PROTOTYPE: throwaway. See README.md.
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { VARIANTS, type VariantKey } from './variants';

const MEMORY = 'prototype-financial-health-variant';

export function PrototypeSwitcher({ current }: { current: VariantKey }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const index = VARIANTS.findIndex(({ key }) => key === current);

  const show = useCallback(
    (key: string) => {
      const next = new URLSearchParams(params);
      next.set('variant', key);
      router.replace(`${pathname}?${next}`, { scroll: false });
    },
    [params, pathname, router],
  );
  const step = useCallback(
    (by: number) => show(VARIANTS[(index + by + VARIANTS.length) % VARIANTS.length]!.key),
    [index, show],
  );

  // The Period control writes its own URL, without the variant: put it back.
  useEffect(() => {
    if (params.has('variant')) {
      sessionStorage.setItem(MEMORY, current);
      return;
    }
    const kept = sessionStorage.getItem(MEMORY);
    if (kept && kept !== 'today') show(kept);
  }, [params, current, show]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement;
      // The charts and the segmented controls walk with the arrow keys too.
      if (target.closest('input, textarea, select, [contenteditable], figure, [role="radiogroup"]'))
        return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  if (process.env.NODE_ENV === 'production') return null;
  const button = 'grid size-9 cursor-pointer place-items-center rounded-full hover:bg-ink-hover';
  return (
    <div
      role="group"
      aria-label="Prototype variant"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-ink p-1 text-sm whitespace-nowrap text-on-ink shadow-2xl"
    >
      <button
        type="button"
        aria-label="Previous variant"
        className={button}
        onClick={() => step(-1)}
      >
        <Chevron className="rotate-180" />
      </button>
      <span className="min-w-40 text-center font-medium">
        {current} ({VARIANTS[index]!.name})
      </span>
      <button type="button" aria-label="Next variant" className={button} onClick={() => step(1)}>
        <Chevron />
      </button>
    </div>
  );
}

const Chevron = ({ className = '' }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 16 16" className={`size-4 ${className}`}>
    <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);
