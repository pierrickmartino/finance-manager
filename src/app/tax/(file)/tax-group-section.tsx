import type { ReactElement } from 'react';
import { EditButton } from '@/components/edit-button';
import { EditDrawer } from '@/components/edit-drawer';
import { CARD_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { TotalAmount } from '@/components/total-amount';
import type { Formatter } from '@/lib/format';
import { taxDrillHref } from '@/lib/tax/links';
import type { TaxGroupTotal } from '@/server/services/tax';
import { CategoryBreakdown, FOLD_CLASS } from './category-breakdown';
import { DeleteTaxGroupButton, EditTaxGroupForm } from './tax-group-forms';
import { PartialMark, TotalRow } from './total-link';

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
    </section>
  );
}

interface TaxGroupRowProps {
  taxGroup: TaxGroupTotal;
  year: number;
  fmt: Formatter;
}

/** A Tax group's name and total, and, folded under them, its Categories, then its Edit button. */
function TaxGroupRow({ taxGroup, year, fmt }: TaxGroupRowProps) {
  const { id, name, categories, mortgageInterestLeftOut } = taxGroup;
  const target = { kind: 'tax-group', itemId: id } as const;
  const categoryCount = categories.length === 1 ? '1 Category' : `${categories.length} Categories`;
  return (
    <TotalRow
      total={taxGroup}
      name={name}
      href={taxDrillHref({ year, section: 'tax-group', id })}
      fmt={fmt}
    >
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
      <div className="-ml-2 flex">
        <EditButton {...target} label={`Edit ${name}`}>
          Edit
        </EditButton>
      </div>
      <EditDrawer
        {...target}
        title="Edit Tax group"
        deletion={<DeleteTaxGroupButton taxGroup={{ id, name }} year={year} />}
      >
        <EditTaxGroupForm taxGroup={{ id, name }} />
      </EditDrawer>
    </TotalRow>
  );
}
