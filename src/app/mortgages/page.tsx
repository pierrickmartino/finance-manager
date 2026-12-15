import type { Metadata } from 'next';
import Link from 'next/link';
import {
  BADGE_CLASS,
  CARD_CLASS,
  PAGE_TITLE_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { realEstatePath } from '@/lib/real-estate/links';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import { swissToday } from '@/server/services/fx/dates';
import { listMortgages } from '@/server/services/mortgages';
import { listRealEstate, type RealEstateValue } from '@/server/services/real-estate';
import { CreateMortgageForm } from './mortgage-forms';
import { CreateRealEstateForm } from './real-estate/real-estate-forms';
import { mortgagePath } from './view';

export const metadata: Metadata = { title: 'Mortgages · Finance Manager' };

/**
 * The Real Estate, each with its value today and linking to its page, then the Mortgages, each
 * linking to its Mortgage page; a new one of either is named here.
 */
export default async function MortgagesPage() {
  const ctx = await getServiceContext();
  const [realEstate, mortgages, fmt] = await Promise.all([
    listRealEstate(ctx, { date: swissToday() }),
    listMortgages(ctx),
    getFormatter(),
  ]);

  return (
    <section className="flex max-w-2xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className={PAGE_TITLE_CLASS}>Mortgages</h1>
        <p className="text-sm text-muted">
          Each Mortgage groups its Tranches, held in one or more loan Accounts.
        </p>
      </header>
      <RealEstateSection realEstate={realEstate} fmt={fmt} />
      <section aria-labelledby="mortgages" className="flex flex-col gap-3">
        <h2 id="mortgages" className={SECTION_TITLE_CLASS}>
          Mortgages
        </h2>
        {mortgages.length === 0 ? (
          <p className="text-sm text-muted">No Mortgage yet. Name one below to start.</p>
        ) : (
          <ul aria-label="Mortgages" className={`${CARD_CLASS} divide-y divide-rule`}>
            {mortgages.map((mortgage) => (
              <li key={mortgage.id}>
                <Link
                  href={mortgagePath(mortgage.id)}
                  className="block px-4 py-3 font-medium hover:bg-sunken"
                >
                  {mortgage.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="new-mortgage" className="flex flex-col gap-2">
        <h2 id="new-mortgage" className={SECTION_TITLE_CLASS}>
          New Mortgage
        </h2>
        <CreateMortgageForm realEstate={realEstate} />
      </section>
    </section>
  );
}

interface RealEstateSectionProps {
  realEstate: readonly RealEstateValue[];
  fmt: Formatter;
}

/** Each Real Estate with its value today in whole CHF, a sold one marked, and a form to add one. */
function RealEstateSection({ realEstate, fmt }: RealEstateSectionProps) {
  return (
    <section aria-labelledby="real-estate" className="flex scroll-mt-4 flex-col gap-3">
      <h2 id="real-estate" className={SECTION_TITLE_CLASS}>
        Real Estate
      </h2>
      {realEstate.length === 0 ? (
        <p className="text-sm text-muted">
          No Real Estate yet. Name the Real Estate a Mortgage is secured on below.
        </p>
      ) : (
        <ul aria-label="Real Estate" className={`${CARD_CLASS} divide-y divide-rule`}>
          {realEstate.map((item) => (
            <li key={item.id}>
              <Link
                href={realEstatePath(item.id)}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-sunken"
              >
                <span className="flex items-center gap-2 font-medium">
                  {item.name}
                  {item.isSold && <span className={BADGE_CLASS.neutral}>Sold</span>}
                </span>
                <span className={`tabular-nums ${item.isSold ? 'text-muted' : ''}`}>
                  {fmt.amount(item.valueMinor, { currency: BASE_CURRENCY, isWhole: true })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <CreateRealEstateForm />
    </section>
  );
}
