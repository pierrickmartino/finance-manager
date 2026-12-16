import type { Metadata } from 'next';
import Link from 'next/link';
import {
  BADGE_CLASS,
  CARD_CLASS,
  PAGE_TITLE_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { wholeChf } from '@/lib/real-estate/format';
import { realEstatePath } from '@/lib/real-estate/links';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { swissToday } from '@/server/services/fx/dates';
import { listMortgages } from '@/server/services/mortgages';
import { listRealEstate, type RealEstateValue } from '@/server/services/real-estate';
import { CreateMortgageForm } from './mortgage-forms';
import { CreateRealEstateForm } from './real-estate/real-estate-forms';
import { mortgagePath } from './view';
// PROTOTYPE — throwaway: `?variant=` swaps the page's rendering (see ./_prototype).
import { PrototypeSwitcher } from '@/components/prototype-switcher';
import { loadProtoData } from './_prototype/data';
import { VARIANT_A_NAME, VariantA } from './_prototype/variant-a';
import { VARIANT_B_NAME, VariantB } from './_prototype/variant-b';
import { VARIANT_C_NAME, VariantC } from './_prototype/variant-c';

const VARIANTS = [
  { key: 'current', name: 'Current page' },
  { key: 'A', name: VARIANT_A_NAME },
  { key: 'B', name: VARIANT_B_NAME },
  { key: 'C', name: VARIANT_C_NAME },
] as const;

export const metadata: Metadata = { title: 'Mortgages · Finance Manager' };

/**
 * The Real Estate, each with its value today and linking to its page, then the Mortgages, each
 * linking to its Mortgage page; a new one of either is named here.
 */
export default async function MortgagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { variant: raw } = await searchParams;
  const variant = VARIANTS.find((v) => v.key === raw)?.key ?? 'A';
  const ctx = await getServiceContext();
  if (variant !== 'current') {
    const data = await loadProtoData(ctx, swissToday(), await getFormatter());
    return (
      <>
        {variant === 'A' && <VariantA data={data} />}
        {variant === 'B' && <VariantB data={data} />}
        {variant === 'C' && <VariantC data={data} />}
        <PrototypeSwitcher variants={VARIANTS} current={variant} />
      </>
    );
  }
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
      <PrototypeSwitcher variants={VARIANTS} current={variant} />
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
                  {wholeChf(item.valueMinor, fmt)}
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
