import { tagsHref, tagsLocationOf, tagsSearchParams, type TagsLocation } from './location';

/**
 * The Tags page's location carried by its forms: a GET form (the filter, the Period's More) keeps
 * the parts it doesn't set, and a form that opens another Tag once done (Merge, Delete) returns to
 * the page as it was left.
 */

/** A URL parameter of the Tags page's location. */
export type TagsLocationField = 'tag' | 'q' | 'sort' | 'period';

interface LocationFieldsProps {
  location: TagsLocation;
  /** The parts the form sets itself, or drops. */
  omit?: readonly TagsLocationField[];
}

/**
 * The location as hidden fields of the form, but for `omit`: only the parts its href keeps, the
 * defaults left out as there.
 */
export function LocationFields({ location, omit = [] }: LocationFieldsProps) {
  const fields = [...tagsSearchParams(location)].filter(
    ([name]) => !omit.includes(name as TagsLocationField),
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
 * The Tags page with this Tag open (none after a delete), keeping the rest of the location the
 * form was sent from.
 */
export function tagsHrefAfterForm(formData: FormData, tagId: string | undefined): string {
  const fields = Object.fromEntries(
    [...formData].filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );
  return tagsHref({ ...tagsLocationOf(fields), tagId });
}
