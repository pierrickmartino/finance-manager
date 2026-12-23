'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { VARIANTS, type VariantKey } from './data';

/** PROTOTYPE: flips between the variants, with the arrow keys too. */
export function PrototypeSwitcher({ current }: { current: VariantKey }) {
  const router = useRouter();
  const pathname = usePathname();
  const index = VARIANTS.findIndex((variant) => variant.key === current);

  const go = (step: number) => {
    const { key } = VARIANTS[(index + step + VARIANTS.length) % VARIANTS.length]!;
    router.replace(key === 'current' ? pathname : `${pathname}?variant=${key}`, { scroll: false });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable], dialog, [role="menu"]'))
        return;
      if (event.key === 'ArrowLeft') go(-1);
      if (event.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const buttonClass = 'rounded-full px-3 py-1.5 hover:bg-paper/15';
  return (
    <div className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-ink p-1 text-sm font-medium whitespace-nowrap text-paper shadow-2xl">
      <button
        type="button"
        aria-label="Previous variant"
        className={buttonClass}
        onClick={() => go(-1)}
      >
        ←
      </button>
      <span className="min-w-36 text-center">
        {current === 'current' ? '' : `${current} · `}
        {VARIANTS[index]!.name}
      </span>
      <button type="button" aria-label="Next variant" className={buttonClass} onClick={() => go(1)}>
        →
      </button>
    </div>
  );
}
