import { transactionCountLabel } from '@/lib/text';
import { CATEGORY_GROUP_TYPE_LABELS, type CategoryGroupType } from '@/lib/categories';
import type { Category, CategoryGroup } from '@/server/services/categories/model';

/** What the Category menu asks before an edit that changes more than its name. */

const TYPE_ARTICLE: Record<CategoryGroupType, string> = {
  income: 'an',
  expense: 'an',
  capital: 'a',
};

const MARK_IS_LOST = 'Its Tax group mark is lost';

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

/** What becomes of `category`'s Tax group mark in a merge into `target`; null when nothing changes. */
function markLoss(category: Category, target: Category): string | null {
  if (category.taxGroupId === null || category.taxGroupId === target.taxGroupId) return null;
  const place =
    target.taxGroupId === null ? 'in no Tax group' : `in the Tax group of "${target.name}"`;
  return `${MARK_IS_LOST}: its Transactions then count ${place}.`;
}

/** The question before deleting a Category, which takes its Tax group mark with it. */
export function deleteConfirmation({ name, taxGroupId }: Category): string {
  const question = `Delete "${name}"?`;
  return taxGroupId === null ? question : `${question} ${MARK_IS_LOST}.`;
}

/**
 * The question before merging `category` into each other Category, by Category id: what moves
 * where, the change of type when the target is of another, and the Tax group mark it loses.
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
        const newType =
          target.groupType === category.groupType
            ? null
            : typeChange('They', category.groupType, target.groupType);
        const sentences = [question, newType, markLoss(category, target)];
        return [target.id, sentences.filter((sentence) => sentence !== null).join(' ')];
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
