import { payeesHref, parsePayeeSort, type PayeeSort } from './sort';

/**
 * A Payees form that opens a Payee once done (New Payee, Merge) carries the list's filter and
 * order as hidden fields, so its action returns to the list as it was left.
 */

/** The list's filter and order, as hidden fields of the form. */
export function LocationFields({ query, sort }: { query: string; sort: PayeeSort }) {
  return (
    <>
      <input type="hidden" name="q" value={query} />
      <input type="hidden" name="sort" value={sort} />
    </>
  );
}

/** The Payees page with this Payee open, keeping the filter and order the form was sent from. */
export function payeesHrefAfterForm(formData: FormData, payeeId: string): string {
  const query = formData.get('q');
  return payeesHref({
    payeeId,
    query: typeof query === 'string' ? query : '',
    sort: parsePayeeSort(formData.get('sort')),
  });
}
