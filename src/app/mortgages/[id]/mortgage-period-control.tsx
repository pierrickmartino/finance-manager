'use client';

import type { ReactElement } from 'react';
import { usePeriodPending } from '@/app/analytics/period-pending';
import { PeriodSegments } from '@/components/period-segments';
import type { PeriodPreset } from '@/lib/analytics/period';
import { mortgagePeriodHref } from '../view';

interface MortgagePeriodControlProps {
  mortgageId: string;
  /** The page's Period: its segment is the chosen one. */
  period: PeriodPreset;
  /** Today, which names the presets ("Since 2025"). */
  today: string;
}

/**
 * The Mortgage page's Period control (ADR-0021, ADR-0025), offering every preset as Analytics
 * does. The choice is kept in the page's own `period` parameter, and the page shows itself
 * pending until the new Period's figures arrive (ADR-0035).
 */
export function MortgagePeriodControl({
  mortgageId,
  period,
  today,
}: MortgagePeriodControlProps): ReactElement {
  const pending = usePeriodPending();
  return (
    <PeriodSegments
      action={mortgagePeriodHref(mortgageId)}
      label="Mortgage Period"
      preset={period}
      today={today}
      href={(preset: PeriodPreset) => mortgagePeriodHref(mortgageId, preset)}
      onNavigate={pending?.go}
      pendingPreset={pending?.pendingPreset}
    />
  );
}
