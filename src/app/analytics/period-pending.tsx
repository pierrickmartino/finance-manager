'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useTransition, type ReactNode } from 'react';
import type { PeriodPreset } from '@/lib/analytics/period';

/** A page read over a Period, while its Period changes. */
interface PeriodPending {
  /** The preset picked, while the page is read over it; null once it has arrived. */
  pendingPreset: PeriodPreset | null;
  /** Reads the page over `preset` at `href`, the page shown as pending meanwhile. */
  go: (href: string, preset: PeriodPreset) => void;
}

const PeriodPendingContext = createContext<PeriodPending | null>(null);

/**
 * Holds a page read over a Period while a new one is read (ADR-0035): picking a preset navigates
 * in a transition, so the old figures stay up, the picked segment shows as chosen at once, and
 * the page's body (`PeriodPendingRegion`) says it is being read again, until the new Period's
 * page arrives. Without it, the Period control's segments are plain links.
 */
export function PeriodPendingProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [target, setTarget] = useState<PeriodPreset | null>(null);
  const go = (href: string, preset: PeriodPreset) => {
    setTarget(preset);
    startTransition(() => router.push(href, { scroll: false }));
  };
  return (
    <PeriodPendingContext value={{ pendingPreset: isPending ? target : null, go }}>
      {children}
    </PeriodPendingContext>
  );
}

/** The page's Period change, when the page holds one (`PeriodPendingProvider`); else null. */
export function usePeriodPending(): PeriodPending | null {
  return useContext(PeriodPendingContext);
}

/**
 * The part of the page read over the Period: dimmed and `aria-busy` while a new Period is read,
 * its figures still the old Period's until the new ones arrive.
 */
export function PeriodPendingRegion({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const isPending = usePeriodPending()?.pendingPreset != null;
  return (
    <div
      aria-busy={isPending || undefined}
      data-testid="period-region"
      className={`${className} transition-opacity duration-200 ease-out ${isPending ? 'opacity-50' : ''}`}
    >
      {children}
    </div>
  );
}
