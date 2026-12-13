import { payeesHref, payeesLocationOf, payeesSearchParams, type PayeesLocation } from './location';

/**
 * The Payees page's location carried by its forms: a GET form (the filter, the Period's More)
 * keeps the parts it doesn't set, and a form that opens a Payee once done (New Payee, Merge)
 * returns to the page as it was left.
 */

/** A URL parameter of the Payees page's location. */
export type PayeesLocationField = 'payee' | 'q' | 'sort' | 'period';

interface LocationFieldsProps {
  location: PayeesLocation;
  /** The parts the form sets itself, or drops. */
  omit?: readonly PayeesLocationField[];
}

/**
 * The location as hidden fields of the form, but for `omit`: only the parts its href keeps, the
 * defaults left out as there.
 */
export function LocationFields({ location, omit = [] }: LocationFieldsProps) {
  const fields = [...payeesSearchParams(location)].filter(
    ([name]) => !omit.includes(name as PayeesLocationField),
  );
  return (
    <>
      {fields.map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}

/**
 * The Payees page with this Payee open (none after a delete), keeping the filter, order and Period
 * the form was sent from.
 */
export function payeesHrefAfterForm(formData: FormData, payeeId: string | undefined): string {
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
