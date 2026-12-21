import { transactionCountLabel } from '@/lib/text';
import { CATEGORY_GROUP_TYPE_LABELS, type CategoryGroupType } from '@/lib/categories';
import type { Category, CategoryGroup } from '@/server/services/categories/model';

/** What the Category menu asks before an edit that changes more than its name. */

const TYPE_ARTICLE: Record<CategoryGroupType, string> = {
  income: 'an',
  expense: 'an',
  capital: 'a',
};

/** " Its Transactions then count as Income instead of Expense." for a change of type. */
function typeChange(subject: string, from: CategoryGroupType, to: CategoryGroupType): string {
  return `${subject} then count as ${CATEGORY_GROUP_TYPE_LABELS[to]} instead of ${CATEGORY_GROUP_TYPE_LABELS[from]}.`;
}

/**
 * The question before moving `category` into each group of another type, by group id: the move
 * turns its Transactions into that type's. A group of its own type asks nothing.
 */
export function moveConfirmations(
  category: Category,
  groups: readonly CategoryGroup[],
): Record<string, string> {
  return Object.fromEntries(
    groups
      .filter((group) => group.id !== category.groupId && group.type !== category.groupType)
      .map((group) => [
        group.id,
        `Move "${category.name}" to ${group.name}, ${TYPE_ARTICLE[group.type]} ${CATEGORY_GROUP_TYPE_LABELS[group.type]} group? ${typeChange('Its Transactions', category.groupType, group.type)}`,
      ]),
  );
}

/**
 * The question before merging `category` into each other Category, by Category id: what moves
 * where, and the change of type when the target is of another.
 */
export function mergeConfirmations(
  category: Category,
  categories: readonly Category[],
): Record<string, string> {
  const count = transactionCountLabel(category.transactionCount);
  return Object.fromEntries(
    categories
      .filter((target) => target.id !== category.id)
      .map((target) => {
        const question = `Move ${count} of "${category.name}" to ${target.groupName} › ${target.name} and delete "${category.name}"?`;
        return [
          target.id,
          target.groupType === category.groupType
            ? question
            : `${question} ${typeChange('They', category.groupType, target.groupType)}`,
        ];
      }),
  );
}

/** The days a Period's Intervals span, inclusive; undefined with none. */
export function periodDays(
  intervals: readonly { from: string; to: string }[],
): { from: string; to: string } | undefined {
  const first = intervals[0];
  const last = intervals.at(-1);
  return first && last ? { from: first.from, to: last.to } : undefined;
}
