import { ChoiceField } from '@/components/choice-field';
import { MissingPrerequisite } from '@/components/missing-prerequisite';
import { addHref } from '@/lib/add-param';
import { PENSION_PATH } from '@/lib/pension/links';
import type { Holder } from '@/server/services/pension';

interface HolderFieldProps {
  holders: readonly Holder[];
  /** The Holder's id, when editing. */
  defaultValue?: string;
}

/** Whose a Pension asset or a Life policy is: always one Holder. */
export function HolderField({ holders, defaultValue }: HolderFieldProps) {
  return (
    <ChoiceField
      label="Holder"
      name="holderId"
      required
      defaultValue={defaultValue}
      placeholder="Choose whose it is"
      options={holders.map(({ id, name }) => ({ value: id, label: name }))}
    />
  );
}

/** In the Add drawer of an `item` belonging to a Holder, while there is none: links to adding one. */
export function HolderNeeded({ item }: { item: string }) {
  return (
    <MissingPrerequisite href={addHref(PENSION_PATH, '', 'holder')} action="Add Holder">
      A {item} belongs to a Holder, and there is none yet.
    </MissingPrerequisite>
  );
}
