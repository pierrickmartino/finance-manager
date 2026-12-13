'use client';

/**
 * PROTOTYPE — throwaway. Floating bottom bar cycling a page's `?variant=` (← / → keys too). Also
 * remembers the pick in a cookie, so links that drop `?variant=` stay on it. Never in production.
 */
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect } from 'react';

interface PrototypeSwitcherProps {
  variants: readonly string[];
  current: string;
  names?: Readonly<Record<string, string>>;
  cookieName: string;
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

export function PrototypeSwitcher({
  variants,
  current,
  names,
  cookieName,
}: PrototypeSwitcherProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const go = useCallback(
    (step: number) => {
      const index = Math.max(0, variants.indexOf(current));
      const next = variants[(index + step + variants.length) % variants.length]!;
      document.cookie = `${cookieName}=${next}; path=/; max-age=86400; samesite=lax`;
      const params = new URLSearchParams(searchParams.toString());
      params.set('variant', next);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [variants, current, cookieName, searchParams, pathname, router],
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
  return (
    <div className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#ff3d8b] px-2 py-1.5 text-sm font-medium text-white shadow-2xl ring-2 ring-white/70">
      <button
        type="button"
        onClick={() => go(-1)}
        aria-label="Previous variant"
        className="rounded-full px-2 hover:bg-white/20"
      >
        ←
      </button>
      <span className="px-2 whitespace-nowrap">
        {current}
        {names?.[current] ? ` (${names[current]})` : ''}
      </span>
      <button
        type="button"
        onClick={() => go(1)}
        aria-label="Next variant"
        className="rounded-full px-2 hover:bg-white/20"
      >
        →
      </button>
    </div>
  );
}
