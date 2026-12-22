'use client';

import { useEffect, useRef, type ReactNode } from 'react';

const SETTINGS_HASH = '#settings';

/**
 * The Manage tab's folded Settings. A link to them (`#settings`, the tab's own index) opens them,
 * on arrival and from within the page, rather than landing on a closed fold.
 */
export function SettingsFold({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const openForHash = () => {
      if (window.location.hash === SETTINGS_HASH && ref.current) ref.current.open = true;
    };
    openForHash();
    window.addEventListener('hashchange', openForHash);
    return () => window.removeEventListener('hashchange', openForHash);
  }, []);

  return (
    <details ref={ref} className="group flex flex-col gap-3">
      <summary className="cursor-pointer marker:text-muted">{summary}</summary>
      {children}
    </details>
  );
}
