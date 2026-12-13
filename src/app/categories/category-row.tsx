import Link from 'next/link';
import { ActionForm } from '@/components/action-form';
import { INPUT_CLASS } from '@/components/named-list';
import type { Formatter } from '@/lib/format';
import type { Category, CategoryGroup, CategoryTotal } from '@/server/services/categories';
import { PayeeSparklineMark } from '@/app/payees/payee-sparkline-mark';
import {
  deleteCategoryAction,
  mergeCategoryAction,
  moveCategoryAction,
  renameCategoryAction,
  shiftCategoryAction,
} from './actions';
import { Menu } from '@/components/menu';
import { DANGER_BUTTON_CLASS, GHOST_BUTTON_CLASS } from '@/components/surface';
import { categoryTotalText, sparklineIntervals, usagePercent } from './view';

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
  isFirst: boolean;
  isLast: boolean;
  fmt: Formatter;
}

/**
 * One Category: its colour, its name (narrowing the pane to it), its share of the group over the
 * Period, its trend and Category total, and its Transactions link, with every edit behind a ⋯ menu.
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
  isFirst,
  isLast,
  fmt,
}: CategoryRowProps) {
  const { id, name, groupId, groupType, transactionCount } = category;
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
        <Link
          id={`category-${id}`}
          href={focusHref}
          scroll={false}
          aria-current={isFocus ? 'true' : undefined}
          className="truncate text-sm font-medium hover:underline"
        >
          {name}
        </Link>
        <span aria-hidden className="block h-1 rounded-full bg-sunken">
          <span
            className="block h-1 rounded-full"
            style={{
              width: `${usagePercent(Math.abs(totalMinor ?? 0), maxTotal)}%`,
              backgroundColor: color,
            }}
          />
        </span>
      </span>
      <span className="hidden w-20 sm:block">
        {total && totalMinor !== null && (
          <PayeeSparklineMark
            intervals={sparklineIntervals(groupType, total.intervals)}
            isActive={false}
          />
        )}
      </span>
      <span className="w-28 text-right text-sm tabular-nums">
        {categoryTotalText(totalMinor, fmt)}
      </span>
      <Link
        href={`/transactions?categoryId=${id}`}
        aria-label={`${transactionCount} Transaction${transactionCount === 1 ? '' : 's'} in ${name}`}
        className="w-12 text-right text-sm text-muted tabular-nums hover:underline"
      >
        {transactionCount}
      </Link>
      <Menu
        trigger="⋯"
        label={`Actions for ${name}`}
        triggerClassName={`${GHOST_BUTTON_CLASS} sm:opacity-60 sm:group-hover:opacity-100`}
      >
        <ActionForm action={renameCategoryAction.bind(null, id)} label={`Rename ${name}`}>
          <input
            name="name"
            aria-label={`Name of ${name}`}
            defaultValue={name}
            required
            maxLength={100}
            className={`${INPUT_CLASS} min-w-0 flex-1`}
          />
          <button type="submit" className={GHOST_BUTTON_CLASS}>
            Rename
          </button>
        </ActionForm>
        <div className="flex gap-1">
          <ActionForm
            action={shiftCategoryAction.bind(null, groupId, id, -1)}
            label={`Move ${name} up`}
          >
            <button type="submit" disabled={isFirst} className={GHOST_BUTTON_CLASS}>
              ↑ Move up
            </button>
          </ActionForm>
          <ActionForm
            action={shiftCategoryAction.bind(null, groupId, id, 1)}
            label={`Move ${name} down`}
          >
            <button type="submit" disabled={isLast} className={GHOST_BUTTON_CLASS}>
              ↓ Move down
            </button>
          </ActionForm>
        </div>
        {groups.length > 1 && (
          <ActionForm action={moveCategoryAction.bind(null, id)} label={`Move ${name}`}>
            <select
              name="groupId"
              aria-label={`Move ${name} to`}
              required
              className={`${INPUT_CLASS} min-w-0 flex-1`}
            >
              <option value="">Move to group…</option>
              {groups
                .filter((group) => group.id !== groupId)
                .map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
            </select>
            <button type="submit" className={GHOST_BUTTON_CLASS}>
              Move
            </button>
          </ActionForm>
        )}
        {categories.length > 1 && (
          <ActionForm
            action={mergeCategoryAction.bind(null, id)}
            label={`Merge ${name}`}
            confirmMessage={`Move every Transaction of "${name}" to the chosen Category and delete "${name}"?`}
          >
            <select
              name="targetId"
              aria-label={`Merge ${name} into`}
              required
              className={`${INPUT_CLASS} min-w-0 flex-1`}
            >
              <option value="">Merge into…</option>
              {categories
                .filter((other) => other.id !== id)
                .map((other) => (
                  <option key={other.id} value={other.id}>
                    {other.groupName} › {other.name}
                  </option>
                ))}
            </select>
            <button type="submit" className={GHOST_BUTTON_CLASS}>
              Merge
            </button>
          </ActionForm>
        )}
        <div className="border-t border-rule pt-3">
          <ActionForm
            action={deleteCategoryAction.bind(null, id)}
            label={`Delete ${name}`}
            confirmMessage={`Delete "${name}"?`}
          >
            <button type="submit" className={DANGER_BUTTON_CLASS}>
              Delete Category
            </button>
          </ActionForm>
        </div>
      </Menu>
    </li>
  );
}
