'use client';

import type { ReactElement } from 'react';
import { usePeriodPending } from '@/app/analytics/period-pending';
import { PeriodSegments } from '@/components/period-segments';
import type { PeriodPreset } from '@/lib/analytics/period';
import { LocationFields } from './form-location';
import { payeesHref, type PayeesPageLocation } from './location';

interface PayeesPeriodControlProps {
  /** Where the page stands: its Period's segment is the chosen one. */
  location: PayeesPageLocation;
  /** Today, which names the presets ("Since 2025"). */
  today: string;
}

/**
 * The Payees page's Period control (ADR-0021, ADR-0025), offering every preset as Analytics does.
 * The choice is kept in the page's own `period` parameter, apart from Analytics' Period; picking
 * one keeps the selected Payee, the filter and the order, and shows the page pending until the
 * new Period's figures arrive (ADR-0035).
 */
export function PayeesPeriodControl({ location, today }: PayeesPeriodControlProps): ReactElement {
  const pending = usePeriodPending();
  return (
    <PeriodSegments
      action="/payees"
      label="Payees Period"
      preset={location.period}
      today={today}
      href={(period: PeriodPreset) => payeesHref({ ...location, period })}
      onNavigate={pending?.go}
      pendingPreset={pending?.pendingPreset}
    >
      {/* What the links keep, sent along with a choice from More. */}
      <LocationFields location={location} omit={['period']} />
    </PeriodSegments>
  );
}
