import Link from 'next/link';
import { SEGMENT_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import { payeesHref, type PayeesLocation } from './location';
import type { PayeeSort } from './sort';

const SORT_LABELS: Record<PayeeSort, string> = {
  name: 'A–Z',
  spend: 'Largest spend',
};

/** Switches the Payees list between A-Z and largest spend in the Period, keeping the rest. */
export function PayeeSortControl({ location }: { location: PayeesLocation }) {
  const sort = location.sort ?? 'name';
  return (
    <div role="group" aria-label="Order Payees" className={`${SEGMENTED_CONTROL_CLASS} self-start`}>
      {(Object.keys(SORT_LABELS) as PayeeSort[]).map((option) => (
        <Link
          key={option}
          href={payeesHref({ ...location, sort: option })}
          scroll={false}
          aria-current={option === sort ? 'true' : undefined}
          className={SEGMENT_CLASS[option === sort ? 'on' : 'off']}
        >
          {SORT_LABELS[option]}
        </Link>
      ))}
    </div>
  );
}
