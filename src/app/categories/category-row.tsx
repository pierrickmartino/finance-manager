import { DATA_LINK_CLASS } from '@/components/data-table';
import { TotalAmount } from '@/components/total-amount';
import { Icon } from '@/components/app-shell/icon';
import Link from 'next/link';
import { ActionForm } from '@/components/action-form';
import { ChoiceField } from '@/components/choice-field';
import { EditButton } from '@/components/edit-button';
import { EditDrawer } from '@/components/edit-drawer';
import type { PeriodPreset } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import { transactionCountLabel } from '@/lib/text';
import {
  CATEGORY_GROUP_TYPE_LABELS,
  type Category,
  type CategoryGroup,
  type CategoryTotal,
} from '@/server/services/categories';
import { PayeeSparklineMark } from '@/app/payees/payee-sparkline-mark';
import {
  deleteCategoryAction,
  mergeCategoryAction,
  moveCategoryAction,
  shiftCategoryAction,
} from './actions';
import { Menu } from '@/components/menu';
import { DANGER_BUTTON_CLASS, GHOST_BUTTON_CLASS, TEXT_LINK_CLASS } from '@/components/surface';
import { EditCategoryForm } from './category-forms';
import { categoryTransactionsHref } from './category-links';
import { CategoryNameLink } from './category-name-link';
import { deleteConfirmation, mergeConfirmations, moveConfirmations, periodDays } from './edits';
import { groupsByType, sparklineIntervals, usagePercent } from './view';

/** The row's columns after the name, shared with the list's header row so they line up. */
export const ROW_COLUMN_CLASS = {
  trend: 'hidden w-20 shrink-0 sm:block',
  total: 'w-28 shrink-0 text-right',
  count: 'hidden w-24 shrink-0 text-right sm:block',
  /** The ⋯ toggle's width, so the header row leaves room for it. */
  menu: 'w-9 shrink-0',
} as const;

interface CategoryRowProps {
  category: Category;
  groups: CategoryGroup[];
  categories: Category[];
  /** Its Category total over the page's Period. */
  total: CategoryTotal | undefined;
  /** The largest Category total in this group, either sign, which fills the share bar. */
  maxTotal: number;
  /** Its series colour, as on the group's chart. */
  color: string;
  /** In focus: the chart and Recent Transactions narrow to it. */
  isFocus: boolean;
  /** The page narrowed to it, or back to the whole group when it is in focus. */
  focusHref: string;
  /** The page's Period, which a delete keeps. */
  period: PeriodPreset;
  isFirst: boolean;
  isLast: boolean;
  fmt: Formatter;
}

/**
 * One Category: its colour, its name (narrowing the pane to it), its share of the group over the
 * Period, its trend, its Category total and its Transactions in the Period, with every edit
 * behind a ⋯ menu. Below `sm` the count goes under the name, so the name keeps its width.
 */
export function CategoryRow({
  category,
  groups,
  categories,
  total,
  maxTotal,
  color,
  isFocus,
  focusHref,
  period,
  isFirst,
  isLast,
  fmt,
}: CategoryRowProps) {
  const { id, name, groupId, groupType } = category;
  const totalMinor = total?.totalMinor ?? null;
  return (
    <li
      aria-labelledby={`category-${id}`}
      className={`group flex items-center gap-4 px-4 py-2.5 ${isFocus ? 'bg-sunken' : ''}`}
    >
      <span
        aria-hidden
        className="size-2.5 shrink-0 rounded-sm"
        style={{ backgroundColor: color }}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <CategoryNameLink
          id={id}
          name={name}
          href={focusHref}
          isFocus={isFocus}
          moveUp={isFirst ? undefined : shiftCategoryAction.bind(null, groupId, id, -1)}
          moveDown={isLast ? undefined : shiftCategoryAction.bind(null, groupId, id, 1)}
        />
        <span aria-hidden className="block h-1 rounded-full bg-sunken">
          <span
            className="block h-1 rounded-full"
            style={{
              width: `${usagePercent(Math.abs(totalMinor ?? 0), maxTotal)}%`,
              backgroundColor: color,
            }}
          />
        </span>
        <span className="text-xs sm:hidden">
          <PeriodCount category={category} total={total} isWordy />
        </span>
      </span>
      <span className={ROW_COLUMN_CLASS.trend}>
        {total && totalMinor !== null && (
          <PayeeSparklineMark
            intervals={sparklineIntervals(groupType, total.intervals)}
            isActive={false}
          />
        )}
      </span>
      <span className={`${ROW_COLUMN_CLASS.total} text-sm tabular-nums`}>
        <TotalAmount minor={totalMinor} fmt={fmt} />
      </span>
      <span className={`${ROW_COLUMN_CLASS.count} text-sm`}>
        <PeriodCount category={category} total={total} />
      </span>
      <CategoryMenu
        category={category}
        groups={groups}
        categories={categories}
        isFirst={isFirst}
        isLast={isLast}
      />
      <CategoryEditDrawer category={category} period={period} />
    </li>
  );
}

interface PeriodCountProps {
  category: Category;
  total: CategoryTotal | undefined;
  /** "10 Transactions" where no column header names the figure (below `sm`); else "10". */
  isWordy?: boolean;
}

/**
 * Its Transactions in the Period, as the total line counts them, opening them over the Period's
 * days; a muted 0 when it has none there.
 */
function PeriodCount({ category, total, isWordy = false }: PeriodCountProps) {
  const count = total?.transactionCount ?? 0;
  const days = total && periodDays(total.intervals);
  const text = isWordy ? transactionCountLabel(count) : String(count);
  if (count === 0 || !days) return <span className="text-muted tabular-nums">{text}</span>;
  return (
    <Link
      href={categoryTransactionsHref(category.id, days)}
      aria-label={`${transactionCountLabel(count)} in ${category.name} in the Period`}
      className={`text-muted tabular-nums ${DATA_LINK_CLASS} ${TEXT_LINK_CLASS}`}
    >
      {text}
    </Link>
  );
}

interface CategoryMenuProps {
  category: Category;
  groups: CategoryGroup[];
  categories: Category[];
  isFirst: boolean;
  isLast: boolean;
}

/** The ⋯ menu: Edit, which opens the Edit drawer, reorder, move to another group, and merge. */
function CategoryMenu({ category, groups, categories, isFirst, isLast }: CategoryMenuProps) {
  const { id, name, groupId } = category;
  const others = groups.filter((group) => group.id !== groupId);
  const sections = groupsByType(groups);
  return (
    <Menu
      trigger={<Icon name="more" />}
      label={`Actions for ${name}`}
      triggerClassName={`${GHOST_BUTTON_CLASS} sm:opacity-60 sm:group-hover:opacity-100`}
    >
      <div>
        <EditButton kind="category" itemId={id} label={`Edit ${name}`}>
          Edit Category
        </EditButton>
      </div>
      <div className="flex gap-1">
        <ActionForm
          action={shiftCategoryAction.bind(null, groupId, id, -1)}
          label={`Move ${name} up`}
          successMessage="Moved up."
        >
          <button type="submit" disabled={isFirst} className={GHOST_BUTTON_CLASS}>
            <Icon name="arrowUp" />
            Move up
          </button>
        </ActionForm>
        <ActionForm
          action={shiftCategoryAction.bind(null, groupId, id, 1)}
          label={`Move ${name} down`}
          successMessage="Moved down."
        >
          <button type="submit" disabled={isLast} className={GHOST_BUTTON_CLASS}>
            <Icon name="arrowDown" />
            Move down
          </button>
        </ActionForm>
      </div>
      <p className="-mt-2 text-xs text-muted">Or Alt+↑ and Alt+↓ on its name.</p>
      {others.length > 0 && (
        <ActionForm
          action={moveCategoryAction.bind(null, id)}
          label={`Move ${name}`}
          confirmByValue={{ field: 'groupId', messages: moveConfirmations(category, groups) }}
        >
          <ChoiceField
            label={`Move ${name} to`}
            isLabelHidden
            name="groupId"
            required
            placeholder="Move to group…"
            className="min-w-0 flex-1"
            options={sections.flatMap((section) =>
              section.groups
                .filter((group) => group.id !== groupId)
                .map((group) => ({
                  value: group.id,
                  label: group.name,
                  group: CATEGORY_GROUP_TYPE_LABELS[section.type],
                })),
            )}
          />
          <button type="submit" className={`${GHOST_BUTTON_CLASS} pointer-coarse:min-h-11`}>
            Move
          </button>
        </ActionForm>
      )}
      {categories.length > 1 && (
        <ActionForm
          action={mergeCategoryAction.bind(null, id)}
          label={`Merge ${name}`}
          confirmMessage={`Move every Transaction of "${name}" to the chosen Category and delete "${name}"?`}
          confirmByValue={{
            field: 'targetId',
            messages: mergeConfirmations(category, categories),
          }}
        >
          <ChoiceField
            label={`Merge ${name} into`}
            isLabelHidden
            name="targetId"
            required
            placeholder="Merge into…"
            className="min-w-0 flex-1"
            options={sections.flatMap((section) =>
              section.groups.flatMap((group) =>
                group.categories
                  .filter((other) => other.id !== id)
                  .map((other) => ({
                    value: other.id,
                    label: other.name,
                    group: `${group.name} · ${CATEGORY_GROUP_TYPE_LABELS[group.type]}`,
                  })),
              ),
            )}
          />
          <button type="submit" className={`${GHOST_BUTTON_CLASS} pointer-coarse:min-h-11`}>
            Merge
          </button>
        </ActionForm>
      )}
    </Menu>
  );
}

/** Its name, in the Edit drawer (ADR-0058), and Delete while nothing uses it. */
function CategoryEditDrawer({ category, period }: Pick<CategoryRowProps, 'category' | 'period'>) {
  const { id, name, groupId, transactionCount } = category;
  return (
    <EditDrawer
      kind="category"
      itemId={id}
      title="Edit Category"
      deletion={
        transactionCount === 0 ? (
          <ActionForm
            action={deleteCategoryAction.bind(null, id, groupId, period)}
            label={`Delete ${name}`}
            confirmMessage={deleteConfirmation(category)}
          >
            <button type="submit" className={DANGER_BUTTON_CLASS}>
              Delete Category
            </button>
          </ActionForm>
        ) : (
          <p className="text-xs text-muted">
            {transactionCountLabel(transactionCount)} {transactionCount === 1 ? 'uses' : 'use'} it.
            Merge it into another Category to delete it.
          </p>
        )
      }
    >
      <EditCategoryForm id={id} name={name} />
    </EditDrawer>
  );
}
