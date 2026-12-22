'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { VARIANTS } from './model';

/** Whether the arrow keys belong to what has focus: a field, or the playhead. */
const ownsArrows = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.closest('input, textarea, select, [role="slider"], [role="menu"], [role="dialog"]') !==
      null);

/** PROTOTYPE: the floating bar flipping between the variants. Hidden in production builds. */
export function PrototypeSwitcher({ current }: { current: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const index = Math.max(
    0,
    VARIANTS.findIndex((variant) => variant.key === current),
  );
  const go = (step: number) => {
    const next = VARIANTS[(index + step + VARIANTS.length) % VARIANTS.length]!;
    const search = new URLSearchParams(params.toString());
    search.set('variant', next.key);
    router.replace(`/categories?${search}`, { scroll: false });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || ownsArrows(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'ArrowLeft') go(-1);
      if (event.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (process.env.NODE_ENV === 'production') return null;
  const variant = VARIANTS[index]!;
  const arrow = 'rounded-full px-3 py-1.5 hover:bg-black/10';
  return (
    <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center rounded-full bg-[oklch(0.93_0.16_100)] p-1 text-sm font-semibold whitespace-nowrap text-black shadow-2xl ring-2 ring-black">
      <button type="button" aria-label="Previous variant" onClick={() => go(-1)} className={arrow}>
        ←
      </button>
      <span className="px-2">
        {variant.key} ({variant.name})
      </span>
      <button type="button" aria-label="Next variant" onClick={() => go(1)} className={arrow}>
        →
      </button>
    </div>
  );
}
