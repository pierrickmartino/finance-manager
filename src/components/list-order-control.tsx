import Link from 'next/link';
import type { ReactElement } from 'react';
import { SEGMENT_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import type { ListOrder } from '@/lib/spend-order';

const ORDER_LABELS: Record<ListOrder, string> = {
  name: 'A–Z',
  spend: 'Largest spend',
};

interface ListOrderControlProps {
  /** The control's accessible name, such as "Order Payees". */
  label: string;
  order: ListOrder;
  /** The page with this order, the rest of its location kept. */
  href: (order: ListOrder) => string;
}

/** Switches a list between A-Z and largest spend in the Period (the Payees and Tags lists). */
export function ListOrderControl({ label, order, href }: ListOrderControlProps): ReactElement {
  return (
    <div role="group" aria-label={label} className={`${SEGMENTED_CONTROL_CLASS} self-start`}>
      {(Object.keys(ORDER_LABELS) as ListOrder[]).map((option) => (
        <Link
          key={option}
          href={href(option)}
          scroll={false}
          aria-current={option === order ? 'true' : undefined}
          className={SEGMENT_CLASS[option === order ? 'on' : 'off']}
        >
          {ORDER_LABELS[option]}
        </Link>
      ))}
    </div>
  );
}
