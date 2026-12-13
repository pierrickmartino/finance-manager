'use client';

import type { ReactElement } from 'react';
import { usePeriodPending } from '@/app/analytics/period-pending';
import { PeriodSegments } from '@/components/period-segments';
import type { PeriodPreset } from '@/lib/analytics/period';
import { categoriesHref, categoriesSearchParams, type CategoriesPageLocation } from './location';

interface CategoriesPeriodControlProps {
  /** Where the page stands: its Period's segment is the chosen one. */
  location: CategoriesPageLocation;
  /** Today, which names the presets ("Since 2025"). */
  today: string;
}

/**
 * The Categories page's Period control (ADR-0021, ADR-0025), offering every preset as Analytics
 * does. The choice is kept in the page's own `period` parameter, apart from Analytics' Period;
 * picking one keeps the selected group and Category, and shows the page pending until the new
 * Period's figures arrive (ADR-0035).
 */
export function CategoriesPeriodControl({
  location,
  today,
}: CategoriesPeriodControlProps): ReactElement {
  const kept = [...categoriesSearchParams({ ...location, period: undefined })];
  const pending = usePeriodPending();
  return (
    <PeriodSegments
      action="/categories"
      label="Categories Period"
      preset={location.period}
      today={today}
      href={(period: PeriodPreset) => categoriesHref({ ...location, period })}
      onNavigate={pending?.go}
      pendingPreset={pending?.pendingPreset}
    >
      {/* What the links keep, sent along with a choice from More. */}
      {kept.map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </PeriodSegments>
  );
}
