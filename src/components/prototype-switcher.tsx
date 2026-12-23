'use client';

/* PROTOTYPE, throwaway: the floating bar that flips between a page's `?variant=`s. Never in production. */
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect } from 'react';

export interface PrototypeVariant {
  /** The `?variant=` value; blank is the page as it is today. */
  key: string;
  name: string;
}

/** Where the arrow keys already mean something else. */
const KEEPS_ARROWS =
  'input, textarea, select, [contenteditable], [role=slider], [role=listbox], dialog';

export function PrototypeSwitcher({ variants }: { variants: readonly PrototypeVariant[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const found = variants.findIndex(({ key }) => key === (search.get('variant') ?? ''));
  const index = Math.max(0, found);
  const current = variants[index]!;

  const step = useCallback(
    (by: number) => {
      const next = variants[(index + by + variants.length) % variants.length]!;
      const params = new URLSearchParams(search);
      if (next.key) params.set('variant', next.key);
      else params.delete('variant');
      router.replace(`${pathname}?${params}` as Parameters<typeof router.replace>[0], {
        scroll: false,
      });
    },
    [index, pathname, router, search, variants],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if ((event.target as Element | null)?.closest?.(KEEPS_ARROWS)) return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

  if (process.env.NODE_ENV === 'production') return null;
  return (
    <div
      role="group"
      aria-label="Prototype variants"
      className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-ink p-1 text-sm font-medium text-paper shadow-2xl lg:bottom-5"
    >
      <button
        type="button"
        aria-label="Previous variant"
        onClick={() => step(-1)}
        className="size-8 rounded-full hover:bg-ink-hover"
      >
        ←
      </button>
      <span aria-live="polite" className="min-w-36 text-center whitespace-nowrap">
        {current.key ? `${current.key} (${current.name})` : current.name}
      </span>
      <button
        type="button"
        aria-label="Next variant"
        onClick={() => step(1)}
        className="size-8 rounded-full hover:bg-ink-hover"
      >
        →
      </button>
    </div>
  );
}
