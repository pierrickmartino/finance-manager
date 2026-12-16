import type { Metadata } from 'next';
import { PAGE_TITLE_CLASS, SECTION_TITLE_CLASS, SMALL_BUTTON_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { loanToValueTone } from '@/lib/mortgages/loan-to-value';
import { wholeChf } from '@/lib/real-estate/format';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { swissToday } from '@/server/services/fx/dates';
import { listMortgagesOverview, type MortgagesTotals } from '@/server/services/mortgages';
import { KeyFigure } from './key-figure';
import { CreateMortgageForm } from './mortgage-forms';
import { LOAN_TO_VALUE_TONE_CLASS, MortgagesLedger } from './mortgages-ledger';
import { CreateRealEstateForm } from './real-estate/real-estate-forms';

export const metadata: Metadata = { title: 'Mortgages · Finance Manager' };

const MISSING = <span className="text-muted">—</span>;
const NO_RATE = 'No FX rate yet to convert every balance to CHF.';

interface TotalsProps {
  totals: MortgagesTotals;
  mortgageCount: number;
  fmt: Formatter;
}

/**
 * The household's totals in one ruled row, as a Mortgage page's: the Real Estate's value, the
 * Mortgages' Outstanding balance and Net debt (owed, read positive), and the Loan-to-value.
 */
function TotalsRow({ totals, mortgageCount, fmt }: TotalsProps) {
  const owed = (minor: number | null) => (minor === null ? MISSING : wholeChf(0 - minor, fmt));
  const tone = loanToValueTone(totals.loanToValue);
  return (
    <div className="grid grid-cols-2 gap-y-4 border-y border-rule py-4 lg:grid-cols-4 lg:divide-x lg:divide-rule">
      <KeyFigure id="total-value" label="Value" note="Every Real Estate today">
        {wholeChf(totals.valueMinor, fmt)}
      </KeyFigure>
      <KeyFigure
        id="total-outstanding"
        label="Outstanding balance"
        note={
          totals.outstandingBalanceMinor === null
            ? NO_RATE
            : `${mortgageCount} Mortgage${mortgageCount === 1 ? '' : 's'}`
        }
      >
        {owed(totals.outstandingBalanceMinor)}
      </KeyFigure>
      <KeyFigure
        id="total-net-debt"
        label="Net debt"
        note={totals.netDebtMinor === null ? NO_RATE : 'Less the Pledged 3a balances'}
      >
        {owed(totals.netDebtMinor)}
      </KeyFigure>
      <KeyFigure
        id="total-loan-to-value"
        label="Loan-to-value"
        note={tone === 'missing' ? null : 'Above ⅔ in amber, above 80% in coral'}
      >
        <span className={LOAN_TO_VALUE_TONE_CLASS[tone]}>
          {totals.loanToValue === null ? MISSING : fmt.percent(totals.loanToValue)}
        </span>
      </KeyFigure>
    </div>
  );
}

/**
 * The household's Real Estate and Mortgages on one ledger (GLOSSARY: Mortgages page): their
 * totals in a ruled row, then each Real Estate with the Mortgages secured on it, then the forms
 * to name a new one of either.
 */
export default async function MortgagesPage() {
  const ctx = await getServiceContext();
  const [overview, fmt] = await Promise.all([
    listMortgagesOverview(ctx, { date: swissToday() }),
    getFormatter(),
  ]);
  const mortgageCount =
    overview.realEstate.reduce((count, item) => count + item.mortgages.length, 0) +
    overview.unsecured.length;
  const isEmpty = overview.realEstate.length === 0 && mortgageCount === 0;

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className={PAGE_TITLE_CLASS}>Mortgages</h1>
          <p className="text-sm text-muted">
            Each Mortgage is secured on one Real Estate and groups its Tranches. On{' '}
            {fmt.date(overview.date)}.
          </p>
        </div>
        <nav aria-label="Add" className="flex gap-2">
          <a href="#new-real-estate" className={SMALL_BUTTON_CLASS}>
            New Real Estate
          </a>
          <a href="#new-mortgage" className={SMALL_BUTTON_CLASS}>
            New Mortgage
          </a>
        </nav>
      </header>

      {!isEmpty && <TotalsRow totals={overview.totals} mortgageCount={mortgageCount} fmt={fmt} />}

      <section id="real-estate" aria-label="Real Estate" className="scroll-mt-4">
        {isEmpty ? (
          <p className="text-sm text-muted">
            No Real Estate yet. Name the Real Estate a Mortgage is secured on below.
          </p>
        ) : (
          <MortgagesLedger overview={overview} fmt={fmt} />
        )}
      </section>

      <div className="grid max-w-4xl gap-8 md:grid-cols-2">
        <section aria-labelledby="new-real-estate" className="flex flex-col gap-2">
          <h2 id="new-real-estate" className={`${SECTION_TITLE_CLASS} scroll-mt-4`}>
            New Real Estate
          </h2>
          <CreateRealEstateForm />
        </section>
        <section aria-labelledby="new-mortgage" className="flex flex-col gap-2">
          <h2 id="new-mortgage" className={`${SECTION_TITLE_CLASS} scroll-mt-4`}>
            New Mortgage
          </h2>
          <CreateMortgageForm realEstate={overview.realEstate} />
        </section>
      </div>
    </section>
  );
}
