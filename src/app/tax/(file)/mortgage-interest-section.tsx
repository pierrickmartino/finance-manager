import type { ReactElement } from 'react';
import { CARD_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { leftOutForFx } from '@/lib/reporting/drill-summary';
import { taxDrillHref } from '@/lib/tax/links';
import type { MortgageInterestTotal } from '@/server/services/tax';
import { TotalLink } from './total-link';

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
            <li key={mortgage.id} className="flex flex-col gap-1 px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-medium">
                <h3 className="min-w-0 break-words">{mortgage.name}</h3>
                <TotalLink
                  total={mortgage}
                  name={mortgage.name}
                  href={taxDrillHref({ year, section: 'mortgage', id: mortgage.id })}
                  fmt={fmt}
                />
              </div>
              {mortgage.unconvertedCount > 0 && (
                <p className="text-sm text-warning">
                  {leftOutForFx(mortgage.unconvertedCount, 'amount')}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
