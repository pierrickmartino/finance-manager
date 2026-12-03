import Link from 'next/link';
import { SEGMENT_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import { payeesHref, type PayeeSort } from './sort';

const SORT_LABELS: Record<PayeeSort, string> = {
  name: 'A–Z',
  spend: 'Largest 12-month spend',
};

interface PayeeSortControlProps {
  sort: PayeeSort;
  selectedId: string | undefined;
  query: string;
}

/** Switches the Payees list between A-Z and largest 12-month spend, keeping the Payee and filter. */
export function PayeeSortControl({ sort, selectedId, query }: PayeeSortControlProps) {
  return (
    <div role="group" aria-label="Order Payees" className={`${SEGMENTED_CONTROL_CLASS} self-start`}>
      {(Object.keys(SORT_LABELS) as PayeeSort[]).map((option) => (
        <Link
          key={option}
          href={payeesHref({ payeeId: selectedId, query, sort: option })}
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
