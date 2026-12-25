import type { ReactElement } from 'react';
import { CARD_CLASS, GHOST_BUTTON_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { TotalAmount } from '@/components/total-amount';
import type { Formatter } from '@/lib/format';
import { leftOutForFx } from '@/lib/reporting/drill-summary';
import { taxDrillHref } from '@/lib/tax/links';
import type { TaxGroupTotal } from '@/server/services/tax';
import { CategoryBreakdown, FOLD_CLASS } from './category-breakdown';
import { DeleteTaxGroupButton, RenameTaxGroupForm } from './tax-group-forms';
import { PartialMark, TotalLink } from './total-link';

interface TaxGroupSectionProps {
  taxGroups: readonly TaxGroupTotal[];
  year: number;
  fmt: Formatter;
}

/** Each Tax group with its net total in CHF; with none yet, how to begin. */
export function TaxGroupSection({ taxGroups, year, fmt }: TaxGroupSectionProps): ReactElement {
  return (
    <section aria-labelledby="tax-groups" className="flex flex-col gap-3">
      <h2 id="tax-groups" className={SECTION_TITLE_CLASS}>
        Tax groups
      </h2>
      {taxGroups.length === 0 ? (
        <p className="max-w-3xl text-sm text-muted">
          No Tax groups yet. A Tax group is a heading of your own tax return, such as health costs
          or donations: add one, then mark the Categories that belong under it to see its total.
        </p>
      ) : (
        <ul className={`${CARD_CLASS} divide-y divide-rule`}>
          {taxGroups.map((taxGroup) => (
            <TaxGroupRow key={taxGroup.id} taxGroup={taxGroup} year={year} fmt={fmt} />
          ))}
        </ul>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Interest is counted as booked, which may be net of withholding tax. The gross amount is on
        the bank certificate.
      </p>
    </section>
  );
}

interface TaxGroupRowProps {
  taxGroup: TaxGroupTotal;
  year: number;
  fmt: Formatter;
}

/** A Tax group's name and total, and, folded under them, its Categories, then renaming and deleting it. */
function TaxGroupRow({ taxGroup, year, fmt }: TaxGroupRowProps) {
  const { id, name, unconvertedCount, categories, mortgageInterestLeftOut } = taxGroup;
  const categoryCount = categories.length === 1 ? '1 Category' : `${categories.length} Categories`;
  return (
    <li className="flex flex-col gap-1 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-medium">
        <h3 className="min-w-0 break-words">{name}</h3>
        <TotalLink
          total={taxGroup}
          name={name}
          href={taxDrillHref({ year, section: 'tax-group', id })}
          fmt={fmt}
        />
      </div>
      {unconvertedCount > 0 && (
        <p className="text-sm text-warning">{leftOutForFx(unconvertedCount, 'amount')}</p>
      )}
      {mortgageInterestLeftOut && (
        <p className="text-sm text-muted tabular-nums">
          Leaves out <TotalAmount minor={mortgageInterestLeftOut.chfMinor} fmt={fmt} />
          <PartialMark total={mortgageInterestLeftOut} /> of Mortgage interest, listed in its own
          section.
        </p>
      )}
      {categories.length > 0 && (
        <details>
          <summary aria-label={`${categoryCount} of ${name}`} className={FOLD_CLASS}>
            {categoryCount}
          </summary>
          <CategoryBreakdown categories={categories} year={year} fmt={fmt} />
        </details>
      )}
      <details className="group">
        <summary
          aria-label={`Edit ${name}`}
          className={`touch-target -ml-2 ${GHOST_BUTTON_CLASS} list-none group-open:bg-sunken`}
        >
          Edit
        </summary>
        <div className="mt-3 flex flex-col items-start gap-3">
          <RenameTaxGroupForm taxGroup={{ id, name }} />
          <DeleteTaxGroupButton taxGroup={{ id, name }} />
        </div>
      </details>
    </li>
  );
}
