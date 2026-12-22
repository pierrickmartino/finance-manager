import type { ReactElement } from 'react';
import { HiddenParams } from '@/components/hidden-params';
import { paramsOfForm } from '@/lib/list-location';
import {
  payeesHref,
  payeesLocationOf,
  payeesSearchParams,
  type PayeesLocation,
  type PayeesLocationField,
} from './location';

/**
 * The Payees page's location carried by its forms: a GET form (the filter, the Period's More) keeps
 * the parts it doesn't set, and a form that opens a Payee once done (Merge, Delete) returns to
 * the page as it was left.
 */

interface LocationFieldsProps {
  location: PayeesLocation;
  /** The parts the form sets itself, or drops. */
  omit?: readonly PayeesLocationField[];
}

/**
 * The location as hidden fields of the form, but for `omit`: only the parts its href keeps, the
 * defaults left out as there.
 */
export function LocationFields({ location, omit = [] }: LocationFieldsProps): ReactElement {
  return <HiddenParams params={payeesSearchParams(location)} omit={omit} />;
}

/**
 * The Payees page with this Payee open (none after a delete), keeping the rest of the location the
 * form was sent from.
 */
export function payeesHrefAfterForm(formData: FormData, payeeId: string | undefined): string {
  return payeesHref({ ...payeesLocationOf(paramsOfForm(formData)), payeeId });
}
