import type { ReactElement } from 'react';
import { CARD_CLASS, GHOST_BUTTON_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { TotalAmount } from '@/components/total-amount';
import type { Formatter } from '@/lib/format';
import { leftOutForFx } from '@/lib/reporting/drill-summary';
import type { TaxGroupTotal } from '@/server/services/tax';
import { DeleteTaxGroupButton, RenameTaxGroupForm } from './tax-group-forms';

interface TaxGroupSectionProps {
  taxGroups: readonly TaxGroupTotal[];
  fmt: Formatter;
}

/** Each Tax group with its net total in CHF; with none yet, how to begin. */
export function TaxGroupSection({ taxGroups, fmt }: TaxGroupSectionProps): ReactElement {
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
            <TaxGroupRow key={taxGroup.id} taxGroup={taxGroup} fmt={fmt} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** A Tax group's name and total, and, folded under them, renaming and deleting it. */
function TaxGroupRow({ taxGroup, fmt }: { taxGroup: TaxGroupTotal; fmt: Formatter }) {
  const { id, name, chfMinor, unconvertedCount } = taxGroup;
  return (
    <li className="flex flex-col gap-1 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="min-w-0 font-medium break-words">{name}</h3>
        <p className="font-medium whitespace-nowrap tabular-nums">
          <span className="sr-only">Total </span>
          <TotalAmount minor={chfMinor} fmt={fmt} />
          {unconvertedCount > 0 && <span className="text-sm text-muted"> (partial)</span>}
        </p>
      </div>
      {unconvertedCount > 0 && (
        <p className="text-sm text-warning">{leftOutForFx(unconvertedCount, 'amount')}</p>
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
