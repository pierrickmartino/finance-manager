import type { ReactElement } from 'react';
import { CARD_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { taxDrillHref } from '@/lib/tax/links';
import type { MortgageInterestTotal } from '@/server/services/tax';
import { TotalRow } from './total-link';

interface MortgageInterestSectionProps {
  mortgages: readonly MortgageInterestTotal[];
  year: number;
  fmt: Formatter;
}

/** The Mortgage interest booked in the year, a row per Mortgage. */
export function MortgageInterestSection({
  mortgages,
  year,
  fmt,
}: MortgageInterestSectionProps): ReactElement {
  return (
    <section aria-labelledby="mortgage-interest" className="flex flex-col gap-3">
      <h2 id="mortgage-interest" className={SECTION_TITLE_CLASS}>
        Mortgage interest
      </h2>
      {mortgages.length === 0 ? (
        <p className="text-sm text-muted">No Mortgage interest in this Tax year.</p>
      ) : (
        <ul className={`${CARD_CLASS} divide-y divide-rule`}>
          {mortgages.map((mortgage) => (
            <TotalRow
              key={mortgage.id}
              total={mortgage}
              name={mortgage.name}
              href={taxDrillHref({ year, section: 'mortgage', id: mortgage.id })}
              fmt={fmt}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
