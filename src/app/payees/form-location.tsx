import type { PeriodPreset } from '@/lib/analytics/period';
import { payeesHref, payeesLocationOf, type PayeeSort } from './sort';

/**
 * A Payees form that opens a Payee once done (New Payee, Merge) carries the list's filter, order
 * and Period as hidden fields, so its action returns to the page as it was left.
 */

interface LocationFieldsProps {
  query: string;
  sort: PayeeSort;
  period: PeriodPreset;
}

/** The list's filter, order and Period, as hidden fields of the form. */
export function LocationFields({ query, sort, period }: LocationFieldsProps) {
  return (
    <>
      <input type="hidden" name="q" value={query} />
      <input type="hidden" name="sort" value={sort} />
      <input type="hidden" name="period" value={period} />
    </>
  );
}

/**
 * The Payees page with this Payee open, keeping the filter, order and Period the form was sent
 * from.
 */
export function payeesHrefAfterForm(formData: FormData, payeeId: string): string {
  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === 'string' ? value : undefined;
  };
  const { query, sort, period } = payeesLocationOf({
    q: field('q'),
    sort: field('sort'),
    period: field('period'),
  });
  return payeesHref({ payeeId, query, sort, period });
}
