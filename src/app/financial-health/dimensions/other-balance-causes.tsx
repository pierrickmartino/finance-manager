'use client';

import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { useFormatter } from '@/components/formatter-provider';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import {
  BALANCE_CAUSES,
  type BalanceCauseKind,
  type OtherBalanceCauses,
} from '@/lib/financial-health/wealth';

const labelOf = (kind: BalanceCauseKind): string =>
  BALANCE_CAUSES.find((cause) => cause.kind === kind)!.label;

/**
 * What Other balance changes are traced to: a line per cause and Account, then what is not traced,
 * then their sum. Amounts are to the cent, so that the lines are seen to add up.
 */
export function OtherBalanceCausesList({ traced }: { traced: OtherBalanceCauses }): ReactElement {
  const fmt = useFormatter();
  const { total, causes, notTraced } = traced;
  const chf = (amount: number) => fmt.amount(amount, { currency: BASE_CURRENCY, hasPlus: true });
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <figcaption className={GROUP_LABEL_CLASS}>What is behind Other balance changes</figcaption>
      <ul aria-label="What is behind Other balance changes" className="flex flex-col">
        {causes.map(({ kind, accountName, amount, href }) => (
          <li key={`${kind} ${href}`} className="flex items-baseline gap-3 py-1.5 text-sm">
            <span className="flex min-w-0 flex-1 flex-wrap gap-x-2">
              <span className="min-w-0 break-words">{accountName}</span>
              <span className="text-muted">{labelOf(kind)}</span>
            </span>
            <span className="whitespace-nowrap tabular-nums">
              <FigureLink href={href}>{chf(amount)}</FigureLink>
            </span>
          </li>
        ))}
        {notTraced !== 0 && (
          <li className="flex items-baseline gap-3 py-1.5 text-sm">
            <span className="flex-1">Not traced</span>
            <span className="whitespace-nowrap tabular-nums">{chf(notTraced)}</span>
          </li>
        )}
      </ul>
      <p className="flex items-baseline justify-between gap-3 border-t border-rule pt-1.5 text-sm font-medium">
        <span>Other balance changes</span>
        <span className="whitespace-nowrap tabular-nums">{chf(total)}</span>
      </p>
    </figure>
  );
}
