import { INPUT_CLASS } from '@/components/named-list';
import { BADGE_CLASS } from '@/components/surface';
import {
  CATEGORY_GROUP_TYPE_LABELS,
  CATEGORY_GROUP_TYPES,
  type CategoryGroupType,
} from '@/server/services/categories';

export function TypeSelect({ value }: { value?: CategoryGroupType }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      Type
      <select name="type" defaultValue={value ?? 'expense'} className={INPUT_CLASS}>
        {CATEGORY_GROUP_TYPES.map((type) => (
          <option key={type} value={type}>
            {CATEGORY_GROUP_TYPE_LABELS[type]}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * A group's type, as a plain fact: never a status colour, since an Expense is not an error and a
 * list of expenses shouldn't shout (principle 2, "Colour means something").
 */
export function TypeBadge({ type }: { type: CategoryGroupType }) {
  return <span className={BADGE_CLASS.neutral}>{CATEGORY_GROUP_TYPE_LABELS[type]}</span>;
}
