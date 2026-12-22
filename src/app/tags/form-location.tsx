import type { ReactElement } from 'react';
import { HiddenParams } from '@/components/hidden-params';
import { paramsOfForm } from '@/lib/list-location';
import {
  tagsHref,
  tagsLocationOf,
  tagsSearchParams,
  type TagsLocation,
  type TagsLocationField,
} from '@/lib/tags/location';

/**
 * The Tags page's location carried by its forms: a GET form (the filter, the Period's More) keeps
 * the parts it doesn't set, and a form that opens another Tag once done (Merge, Delete) returns to
 * the page as it was left.
 */

interface LocationFieldsProps {
  location: TagsLocation;
  /** The parts the form sets itself, or drops. */
  omit?: readonly TagsLocationField[];
}

/**
 * The location as hidden fields of the form, but for `omit`: only the parts its href keeps, the
 * defaults left out as there.
 */
export function LocationFields({ location, omit = [] }: LocationFieldsProps): ReactElement {
  return <HiddenParams params={tagsSearchParams(location)} omit={omit} />;
}

/**
 * The Tags page with this Tag open (none after a delete), keeping the rest of the location the
 * form was sent from.
 */
export function tagsHrefAfterForm(formData: FormData, tagId: string | undefined): string {
  return tagsHref({ ...tagsLocationOf(paramsOfForm(formData)), tagId });
}
