'use client';

import type { ReactElement } from 'react';
import { PeriodSegments } from '@/components/period-segments';
import type { PeriodPreset } from '@/lib/analytics/period';
import { payeesHref, type PayeesPageLocation } from './sort';

interface PayeesPeriodControlProps {
  /** Where the page stands: its Period's segment is the chosen one. */
  location: PayeesPageLocation;
  /** Today, which names the presets ("Since 2025"). */
  today: string;
}

/**
 * The Payees page's Period control (ADR-0021, ADR-0025), offering every preset as Analytics does.
 * The choice is kept in the page's own `period` parameter, apart from Analytics' Period; picking
 * one keeps the selected Payee, the filter and the order.
 */
export function PayeesPeriodControl({ location, today }: PayeesPeriodControlProps): ReactElement {
  const { payeeId, query, sort } = location;
  return (
    <PeriodSegments
      action="/payees"
      label="Payees Period"
      preset={location.period}
      today={today}
      href={(period: PeriodPreset) => payeesHref({ ...location, period })}
    >
      {/* What the links keep, sent along with a choice from More. */}
      {payeeId && <input type="hidden" name="payee" value={payeeId} />}
      {query && <input type="hidden" name="q" value={query} />}
      {sort === 'spend' && <input type="hidden" name="sort" value={sort} />}
    </PeriodSegments>
  );
}
