'use client';

import { usePeriodPending } from '@/app/analytics/period-pending';
import { PeriodSegments } from '@/components/period-segments';
import type { PeriodPreset } from '@/lib/analytics/period';
import type { VariantKey } from './model';

interface ProtoPeriodControlProps {
  variant: VariantKey;
  period: PeriodPreset;
  today: string;
}

/** PROTOTYPE: the page's Period control, keeping `?variant=`. */
export function ProtoPeriodControl({ variant, period, today }: ProtoPeriodControlProps) {
  const pending = usePeriodPending();
  return (
    <PeriodSegments
      action="/categories"
      label="Categories Period"
      preset={period}
      today={today}
      href={(preset) => `/categories?variant=${variant}&period=${preset}`}
      onNavigate={pending?.go}
      pendingPreset={pending?.pendingPreset}
    >
      <input type="hidden" name="variant" value={variant} />
    </PeriodSegments>
  );
}
