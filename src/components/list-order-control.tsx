import Link from 'next/link';
import type { ReactElement } from 'react';
import { SEGMENT_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import type { ListOrder } from '@/lib/spend-order';

/** A list's two orders, as the control names them. */
export const LIST_ORDER_LABELS: Record<ListOrder, string> = {
  name: 'A–Z',
  spend: 'Largest spend',
};

interface ListOrderControlProps<Order extends string> {
  /** The control's accessible name, such as "Order Payees". */
  label: string;
  /** The orders to choose from, as they are named, in turn. */
  labels: Record<Order, string>;
  order: Order;
  /** The page with this order, the rest of its location kept. */
  href: (order: Order) => string;
}

/** Switches a list's order, such as A-Z or largest spend in the Period (the Tags page). */
export function ListOrderControl<Order extends string>({
  label,
  labels,
  order,
  href,
}: ListOrderControlProps<Order>): ReactElement {
  return (
    <div role="group" aria-label={label} className={`${SEGMENTED_CONTROL_CLASS} self-start`}>
      {(Object.keys(labels) as Order[]).map((option) => (
        <Link
          key={option}
          href={href(option)}
          scroll={false}
          aria-current={option === order ? 'true' : undefined}
          className={`touch-target ${SEGMENT_CLASS[option === order ? 'on' : 'off']}`}
        >
          {labels[option]}
        </Link>
      ))}
    </div>
  );
}
