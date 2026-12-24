import Link from 'next/link';
import type { ReactElement } from 'react';
import { FIGURE_UNDERLINE_IN_GROUP_CLASS } from '@/app/analytics/card/figure-link';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import type { TagCategoryTotal, TagReport } from '@/server/services/tags';
import { tagDrillHref } from './drill-links';
import type { TagsPageLocation } from '@/lib/tags/location';

interface TagCategoriesProps {
  tagName: string;
  report: TagReport;
  location: TagsPageLocation;
  fmt: Formatter;
}

/**
 * Where a Tag's money went: every Category's net over the Period, largest cost first, then
 * Unclassified under a rule of its own. They add up to the Tag total above; each opens its
 * Drill-down. Nothing when nothing counted.
 */
export function TagCategories({
  tagName,
  report,
  location,
  fmt,
}: TagCategoriesProps): ReactElement | null {
  const { categories, queries } = report;
  if (categories.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 border-t border-rule py-3">
      <h3 className={`${GROUP_LABEL_CLASS} px-4`}>Categories, net in {BASE_CURRENCY}</h3>
      <ul aria-label={`Categories of ${tagName}`}>
        {categories.map((category) => (
          <CategoryRow
            key={category.categoryId ?? 'unclassified'}
            category={category}
            href={tagDrillHref(location, queries.byCategory, { row: category.categoryId })}
            fmt={fmt}
          />
        ))}
      </ul>
    </div>
  );
}

interface CategoryRowProps {
  category: TagCategoryTotal;
  href: string;
  fmt: Formatter;
}

/** One Category's name and net, the whole row its link; the amount wears the figures' underline. */
function CategoryRow({ category, href, fmt }: CategoryRowProps) {
  const { categoryId, label, totalMinor } = category;
  const isUnclassified = categoryId === null;
  return (
    <li
      className={isUnclassified ? 'mt-1 border-t border-rule pt-1 first:mt-0 first:border-t-0' : ''}
    >
      <Link
        href={href}
        className="group flex items-baseline justify-between gap-4 px-4 py-1.5 text-sm hover:bg-sunken pointer-coarse:py-3"
      >
        <span className={`min-w-0 break-words ${isUnclassified ? 'text-warning' : ''}`}>
          {label}
        </span>{' '}
        <span
          title={fmt.amount(totalMinor)}
          className={`shrink-0 tabular-nums ${FIGURE_UNDERLINE_IN_GROUP_CLASS}`}
        >
          {fmt.amount(totalMinor, { isWhole: true })}
        </span>
      </Link>
    </li>
  );
}
