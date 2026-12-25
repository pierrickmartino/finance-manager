import type { ReactElement } from 'react';
import {
  DATA_CELL_CLASS,
  DATA_HEAD_CLASS,
  DATA_NAME_CLASS,
  DATA_PHONE_LINE_CLASS,
  DATA_WIDE_CLASS,
  DataTable,
} from '@/components/data-table';
import { SECTION_TITLE_CLASS } from '@/components/surface';
import { CATEGORY_GROUP_TYPE_LABELS } from '@/lib/categories';
import type { CategoryMark, TaxGroup } from '@/server/services/tax';
import { MarkField } from './mark-field';

interface CategoryMarksProps {
  categories: readonly CategoryMark[];
  taxGroups: readonly TaxGroup[];
}

/** Every Category, each with the Tax group it is marked with, changed in place. */
export function CategoryMarks({ categories, taxGroups }: CategoryMarksProps): ReactElement {
  const choices = taxGroups.map(({ id, name }) => ({ id, name }));
  return (
    <section aria-labelledby="category-marks" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="category-marks" className={SECTION_TITLE_CLASS}>
          Categories
        </h2>
        <p className="max-w-3xl text-xs text-muted">
          Choose the Tax group each Category belongs under. The choice is saved at once and holds
          for every Tax year.
        </p>
      </div>
      <DataTable
        label="Categories and their Tax groups"
        empty="No Categories yet. Add some on the Categories page first."
        head={
          <>
            <th className={DATA_HEAD_CLASS}>Category</th>
            <th className={`${DATA_HEAD_CLASS} ${DATA_WIDE_CLASS}`}>Type</th>
            <th className={DATA_HEAD_CLASS}>Tax group</th>
          </>
        }
      >
        {categories.map((category) => (
          <CategoryRow key={category.id} category={category} taxGroups={choices} />
        ))}
      </DataTable>
    </section>
  );
}

function CategoryRow({
  category,
  taxGroups,
}: {
  category: CategoryMark;
  taxGroups: readonly TaxGroup[];
}) {
  const type = CATEGORY_GROUP_TYPE_LABELS[category.groupType];
  return (
    <tr>
      <td className={DATA_NAME_CLASS}>
        <p className="truncate" title={`${category.groupName} › ${category.name}`}>
          <span className="text-muted max-sm:hidden">{category.groupName} › </span>
          {category.name}
        </p>
        <p className={`truncate ${DATA_PHONE_LINE_CLASS}`}>
          {category.groupName} · {type}
        </p>
      </td>
      <td className={`${DATA_CELL_CLASS} ${DATA_WIDE_CLASS} text-muted`}>{type}</td>
      <td className={DATA_CELL_CLASS}>
        <MarkField category={category} taxGroups={taxGroups} />
      </td>
    </tr>
  );
}
