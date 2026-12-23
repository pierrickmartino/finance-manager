'use client';
/** PROTOTYPE: throwaway. Flips a page between its `?variant=` designs; never in production. */

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect } from 'react';

export interface PrototypeVariant {
  /** The `?variant=` it answers to; empty for the page as it is. */
  key: string;
  name: string;
}

/** Where the arrow keys already mean something. */
const KEEPS_ARROWS =
  'input, textarea, select, [contenteditable], [role=slider], [role=combobox], [role=listbox], [data-account-row]';

export function PrototypeSwitcher({
  variants,
  current,
}: {
  variants: readonly PrototypeVariant[];
  current: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const index = Math.max(
    0,
    variants.findIndex((variant) => variant.key === current),
  );
  const step = useCallback(
    (by: number) => {
      const next = variants[(index + by + variants.length) % variants.length]!;
      const query = new URLSearchParams(params);
      if (next.key) query.set('variant', next.key);
      else query.delete('variant');
      const text = query.toString();
      router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
    },
    [index, params, pathname, router, variants],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest(KEEPS_ARROWS)) return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step]);

  if (process.env.NODE_ENV === 'production') return null;
  const { key, name } = variants[index]!;
  const button = 'grid size-9 place-items-center rounded-full hover:bg-paper/10';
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
        className={button}
      >
        ←
      </button>
      <span aria-live="polite" className="min-w-40 text-center">
        {key ? `${key} (${name})` : name}
      </span>
      <button type="button" aria-label="Next variant" onClick={() => step(1)} className={button}>
        →
      </button>
    </div>
  );
}
