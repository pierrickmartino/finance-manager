'use client';

import type { ReactElement } from 'react';
import { usePeriodPending } from '@/app/analytics/period-pending';
import type { PeriodPreset } from '@/lib/analytics/period';

interface PeriodDatesProps {
  /** The dates the page is read over, in words: "25 Aug – 22 Nov 2026". */
  dates: string;
  /** Each preset's dates in words, said at once for a preset picked, while its page is read. */
  presetDates: Partial<Record<PeriodPreset, string>>;
}

/**
 * The Period's dates in a page's header (ADR-0035): the picked preset's at once, never the old
 * Period's beside the new choice.
 */
export function PeriodDates({ dates, presetDates }: PeriodDatesProps): ReactElement {
  const picked = usePeriodPending()?.pendingPreset;
  return (
    <p className="tabular-nums" aria-live="polite">
      {picked ? (presetDates[picked] ?? '…') : dates}
    </p>
  );
}
