'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';

const VARIANTS = [
  { key: null, name: 'Current page' },
  { key: 'A', name: 'Run order' },
  { key: 'B', name: 'Test bench' },
  { key: 'C', name: 'Flow' },
] as const;

/** PROTOTYPE: the floating variant switcher. Not part of the design being judged. */
export function PrototypeSwitcher({ current }: { current: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const index = Math.max(
    0,
    VARIANTS.findIndex((variant) => variant.key === current),
  );
  const hrefAt = (step: number) => {
    const { key } = VARIANTS[(index + step + VARIANTS.length) % VARIANTS.length]!;
    return key ? `${pathname}?variant=${key}` : pathname;
  };
  const previous = hrefAt(-1);
  const next = hrefAt(1);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable]')) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'ArrowLeft') router.replace(previous, { scroll: false });
      if (event.key === 'ArrowRight') router.replace(next, { scroll: false });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [router, previous, next]);

  const { key, name } = VARIANTS[index]!;
  const arrow = 'flex size-9 items-center justify-center rounded-full hover:bg-black/10';
  return (
    <nav
      aria-label="Prototype variants"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#ffe14d] p-1 text-sm font-semibold text-black shadow-2xl"
    >
      <button
        type="button"
        aria-label="Previous variant"
        className={arrow}
        onClick={() => router.replace(previous, { scroll: false })}
      >
        ←
      </button>
      <span className="min-w-36 text-center whitespace-nowrap">
        {key ? `${key} (${name})` : name}
      </span>
      <button
        type="button"
        aria-label="Next variant"
        className={arrow}
        onClick={() => router.replace(next, { scroll: false })}
      >
        →
      </button>
    </nav>
  );
}
