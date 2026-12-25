import type { ReactElement } from 'react';
import { CARD_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import type { TaxCategoryTotal } from '@/server/services/tax';
import { CategoryBreakdown } from './category-breakdown';

interface UngroupedSectionProps {
  categories: readonly TaxCategoryTotal[];
  year: number;
  fmt: Formatter;
}

/** The Categories with amounts in the year and no Tax group, collapsed: a fact, not a problem. */
export function UngroupedSection({
  categories,
  year,
  fmt,
}: UngroupedSectionProps): ReactElement | null {
  if (categories.length === 0) return null;
  return (
    <section aria-label="Categories with no Tax group" className={`${CARD_CLASS} text-sm`}>
      <details>
        <summary className="cursor-pointer px-4 py-3 font-medium">
          Categories with no Tax group ({categories.length})
        </summary>
        <p className="px-4 pb-3 text-muted">
          They have amounts in this Tax year and are in none of the totals above. Look here for one
          you forgot.
        </p>
        <div className="px-4">
          <CategoryBreakdown categories={categories} year={year} fmt={fmt} />
        </div>
      </details>
    </section>
  );
}
