import Link from 'next/link';
import { ActionForm } from '@/components/action-form';
import { INPUT_CLASS } from '@/components/named-list';
import type { Formatter } from '@/lib/format';
import {
  CATEGORY_GROUP_TYPE_LABELS,
  type CategoryGroup,
  type CategoryGroupTotal,
} from '@/server/services/categories';
import { payeeSparklineText } from '@/app/payees/payee-sparkline';
import { PayeeSparklineMark } from '@/app/payees/payee-sparkline-mark';
import { createGroupAction } from './actions';
import { Menu } from '@/components/menu';
import {
  CARD_CLASS,
  GHOST_BUTTON_CLASS,
  GROUP_LABEL_CLASS,
  LIST_ITEM_CLASS,
  LIST_ITEM_QUIET_CLASS,
  PRIMARY_BUTTON_CLASS,
} from '@/components/surface';
import { categoriesHref, type CategoriesPageLocation } from './location';
import { TypeDot, TypeSelect } from './styles';
import { categoryTotalText, groupsByType, sparklineIntervals } from './view';

interface GroupListProps {
  groups: CategoryGroup[];
  /** Each group's total over the page's Period, by group id. */
  totals: ReadonlyMap<string, CategoryGroupTotal>;
  location: CategoriesPageLocation;
  fmt: Formatter;
}

/**
 * The master list: every group, sectioned by type, with its total over the page's Period and its
 * trend across the foot, linking to its detail.
 */
export function GroupList({ groups, totals, location, fmt }: GroupListProps) {
  return (
    <nav aria-label="Category groups" className={`${CARD_CLASS} flex flex-col gap-4 p-3`}>
      {groupsByType(groups).map(({ type, groups: ofType }) => (
        <div key={type} className="flex flex-col gap-1">
          <h2 className={`flex items-center gap-2 px-2 ${GROUP_LABEL_CLASS}`}>
            <TypeDot type={type} />
            {CATEGORY_GROUP_TYPE_LABELS[type]}
          </h2>
          <ul className="flex flex-col gap-0.5">
            {ofType.map((group) => (
              <li key={group.id}>
                <GroupLink
                  group={group}
                  total={totals.get(group.id)}
                  location={location}
                  isActive={group.id === location.groupId}
                  fmt={fmt}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="border-t border-rule pt-3">
        <Menu trigger="+ New group" triggerClassName={`${GHOST_BUTTON_CLASS} inline-block`}>
          <ActionForm
            action={createGroupAction}
            label="New Category group"
            className="flex flex-col gap-2"
          >
            <label className="flex flex-col gap-1 text-sm font-medium">
              Group name
              <input name="name" required maxLength={100} className={INPUT_CLASS} />
            </label>
            <TypeSelect />
            <button type="submit" className={PRIMARY_BUTTON_CLASS}>
              Add group
            </button>
          </ActionForm>
        </Menu>
      </div>
    </nav>
  );
}

interface GroupLinkProps {
  group: CategoryGroup;
  total: CategoryGroupTotal | undefined;
  location: CategoriesPageLocation;
  isActive: boolean;
  fmt: Formatter;
}

function GroupLink({ group, total, location, isActive, fmt }: GroupLinkProps) {
  const totalMinor = total?.totalMinor ?? null;
  const hasTrend = total !== undefined && totalMinor !== null;
  const trendId = `group-trend-${group.id}`;
  return (
    <Link
      aria-describedby={hasTrend ? trendId : undefined}
      href={categoriesHref({ period: location.period, groupId: group.id })}
      scroll={false}
      aria-current={isActive ? 'page' : undefined}
      className={`group flex flex-col gap-1 rounded-lg px-2 py-1.5 text-sm ${
        isActive ? LIST_ITEM_CLASS.selected : LIST_ITEM_CLASS.idle
      }`}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate">{group.name}</span>
        <span
          className={`shrink-0 text-xs tabular-nums ${
            isActive ? LIST_ITEM_QUIET_CLASS.selected : LIST_ITEM_QUIET_CLASS.idle
          }`}
        >
          {categoryTotalText(totalMinor, fmt)}
        </span>
      </span>
      {hasTrend && (
        <>
          <PayeeSparklineMark
            intervals={sparklineIntervals(group.type, total.intervals)}
            isActive={isActive}
          />
          <span id={trendId} hidden>
            {payeeSparklineText(total.intervals, fmt)}
          </span>
        </>
      )}
    </Link>
  );
}
