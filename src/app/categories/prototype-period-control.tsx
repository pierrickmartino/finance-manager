'use client';

/** PROTOTYPE (throwaway): the /categories Period control, as the Payees page's. */
import { PeriodSegments } from '@/components/period-segments';
import type { PeriodPreset } from '@/lib/analytics/period';
import { protoHref, protoParams, type ProtoLocation } from './prototype-location';

export function ProtoPeriodControl({
  location,
  today,
}: {
  location: ProtoLocation;
  today: string;
}) {
  const kept = [...protoParams(location)].filter(([key]) => key !== 'period');
  return (
    <PeriodSegments
      action="/categories"
      label="Categories Period"
      preset={location.period}
      today={today}
      href={(period: PeriodPreset) => protoHref({ ...location, period })}
    >
      {kept.map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
    </PeriodSegments>
  );
}
