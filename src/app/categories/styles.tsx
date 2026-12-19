import { ChoiceField } from '@/components/choice-field';
import { BADGE_CLASS } from '@/components/surface';
import {
  CATEGORY_GROUP_TYPE_LABELS,
  CATEGORY_GROUP_TYPES,
  type CategoryGroupType,
} from '@/server/services/categories';

/** Every group type, as a list's choices: Income, Expense, Capital. */
export const TYPE_OPTIONS = CATEGORY_GROUP_TYPES.map((type) => ({
  value: type,
  label: CATEGORY_GROUP_TYPE_LABELS[type],
}));

export function TypeSelect({ value }: { value?: CategoryGroupType }) {
  return (
    <ChoiceField
      label="Type"
      name="type"
      options={TYPE_OPTIONS}
      defaultValue={value ?? 'expense'}
    />
  );
}

/**
 * A group's type, as a plain fact: never a status colour, since an Expense is not an error and a
 * list of expenses shouldn't shout (principle 2, "Colour means something").
 */
export function TypeBadge({ type }: { type: CategoryGroupType }) {
  return <span className={BADGE_CLASS.neutral}>{CATEGORY_GROUP_TYPE_LABELS[type]}</span>;
}
