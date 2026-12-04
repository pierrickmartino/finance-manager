'use client';

/*
 * PROTOTYPE: throwaway. A floating bar that cycles a page's `?variant=` (see
 * .claude/skills/prototype/UI.md). Not part of the design system; never shown in production.
 */

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect } from 'react';

interface PrototypeSwitcherProps {
  /** The variants' keys and names, in order. */
  variants: ReadonlyArray<{ key: string; name: string }>;
  current: string;
  /** A cookie that remembers the variant, so the page's own links (which drop it) keep it. */
  cookieName: string;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  );
}

export function PrototypeSwitcher({ variants, current, cookieName }: PrototypeSwitcherProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const index = Math.max(
    0,
    variants.findIndex((variant) => variant.key === current),
  );

  const go = useCallback(
    (step: number) => {
      const next = variants[(index + step + variants.length) % variants.length]!;
      document.cookie = `${cookieName}=${next.key}; path=/; max-age=31536000; samesite=lax`;
      const params = new URLSearchParams(searchParams.toString());
      params.set('variant', next.key);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [variants, index, cookieName, searchParams, pathname, router],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'ArrowLeft') go(-1);
      if (event.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  if (process.env.NODE_ENV === 'production') return null;
  const variant = variants[index]!;
  return (
    <div className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#ff3ea5] px-2 py-1 text-sm font-semibold text-white shadow-2xl ring-2 ring-white">
      <button
        type="button"
        onClick={() => go(-1)}
        aria-label="Previous variant"
        className="rounded-full px-2 py-0.5 hover:bg-white/20"
      >
        ←
      </button>
      <span className="px-2 whitespace-nowrap">
        Prototype {variant.key} ({variant.name}) · {index + 1}/{variants.length}
      </span>
      <button
        type="button"
        onClick={() => go(1)}
        aria-label="Next variant"
        className="rounded-full px-2 py-0.5 hover:bg-white/20"
      >
        →
      </button>
    </div>
  );
}
