// PROTOTYPE — throwaway. Variant B, "Balance sheet": the page leads with the household's Equity
// in its Real Estate, then each Real Estate as a split bar (debt | equity) against the 2/3 and
// 80% lending marks, its Mortgages stacked inside the debt part. Creating sits in a side column.

import Link from 'next/link';
import {
  BADGE_CLASS,
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  KEY_FIGURE_AMOUNT_CLASS,
  PAGE_TITLE_CLASS,
  SECTION_TITLE_CLASS,
  STATEMENT_HEADLINE_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { realEstatePath } from '@/lib/real-estate/links';
import type { MortgageSummary, RealEstateSummary } from '@/server/services/mortgages';
import { CreateMortgageForm } from '../mortgage-forms';
import { CreateRealEstateForm } from '../real-estate/real-estate-forms';
import { mortgagePath } from '../view';
import { Chf, FIRST_RANK_LTV, ltvTone, MAX_LTV, Pct } from './bits';
import { groupByRealEstate, totalsOf, type VariantProps } from './data';

export const VARIANT_B_NAME = 'Balance sheet';

/** Debt shades, one per Mortgage in a Real Estate, deep to light. */
const DEBT_SHADES = ['bg-ramp-5', 'bg-ramp-4', 'bg-ramp-3', 'bg-ramp-2'];

export function VariantB({ data }: VariantProps) {
  const { fmt } = data;
  const totals = totalsOf(data);
  const groups = groupByRealEstate(data);
  return (
    <section className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-8">
        <header className="flex flex-col gap-4">
          <h1 className={PAGE_TITLE_CLASS}>Mortgages</h1>
          <div className="flex flex-col gap-1">
            <span className={GROUP_LABEL_CLASS}>Equity in Real Estate</span>
            <span className={STATEMENT_HEADLINE_CLASS}>
              <Chf minor={totals.equityMinor} fmt={fmt} />
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-y-4 border-y border-rule py-4 sm:grid-cols-4 sm:divide-x sm:divide-rule">
            <Figure label="Value">
              <Chf minor={totals.valueMinor} fmt={fmt} />
            </Figure>
            <Figure label="Outstanding">
              <Chf minor={totals.outstandingMinor} fmt={fmt} abs />
            </Figure>
            <Figure label="Net debt">
              <Chf minor={totals.netDebtMinor} fmt={fmt} abs />
            </Figure>
            <Figure label="Loan-to-value" tone={ltvTone(totals.loanToValue)}>
              <Pct share={totals.loanToValue} fmt={fmt} />
            </Figure>
          </dl>
        </header>

        {groups.map(({ realEstate, mortgages }) =>
          realEstate ? (
            <PropertyBar
              key={realEstate.id}
              realEstate={realEstate}
              mortgages={mortgages}
              fmt={fmt}
            />
          ) : (
            <section key="unsecured" className="flex flex-col gap-2">
              <h2 className={SECTION_TITLE_CLASS}>Not secured on any Real Estate</h2>
              <ul className={`${CARD_CLASS} divide-y divide-rule`}>
                {mortgages.map((mortgage) => (
                  <li key={mortgage.id}>
                    <Link
                      href={mortgagePath(mortgage.id)}
                      className="flex justify-between px-4 py-3 hover:bg-sunken"
                    >
                      {mortgage.name}
                      <span className="tabular-nums">
                        <Chf minor={mortgage.outstandingBalanceMinor} fmt={fmt} abs />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ),
        )}
      </div>

      <aside className="flex flex-col gap-6 lg:border-l lg:border-rule lg:pl-6">
        <section className="flex flex-col gap-2">
          <h2 className={SECTION_TITLE_CLASS}>New Real Estate</h2>
          <CreateRealEstateForm />
        </section>
        <section className="flex flex-col gap-2">
          <h2 className={SECTION_TITLE_CLASS}>New Mortgage</h2>
          <CreateMortgageForm realEstate={data.realEstate} />
        </section>
      </aside>
    </section>
  );
}

function Figure({
  label,
  tone = '',
  children,
}: {
  label: string;
  tone?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 sm:px-5 sm:first:pl-0">
      <dt className={GROUP_LABEL_CLASS}>{label}</dt>
      <dd className={`${KEY_FIGURE_AMOUNT_CLASS} whitespace-nowrap ${tone}`}>{children}</dd>
    </div>
  );
}

interface PropertyBarProps {
  realEstate: RealEstateSummary;
  mortgages: MortgageSummary[];
  fmt: Formatter;
}

function PropertyBar({ realEstate, mortgages, fmt }: PropertyBarProps) {
  const value = realEstate.valueMinor;
  const share = (minor: number | null) =>
    minor === null || value === 0 ? 0 : Math.min((Math.abs(minor) / value) * 100, 100);
  return (
    <section aria-label={realEstate.name} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={`${SECTION_TITLE_CLASS} flex items-center gap-2`}>
          <Link href={realEstatePath(realEstate.id)} className="hover:underline">
            {realEstate.name}
          </Link>
          {realEstate.isSold && <span className={BADGE_CLASS.neutral}>Sold</span>}
        </h2>
        <span className="text-sm text-muted tabular-nums">
          Valued <Chf minor={value} fmt={fmt} /> ·{' '}
          <span className={ltvTone(realEstate.loanToValue)}>
            LTV <Pct share={realEstate.loanToValue} fmt={fmt} />
          </span>
        </span>
      </div>

      <div className="relative">
        <div className="flex h-10 overflow-hidden rounded-sm bg-sunken">
          {mortgages.map((mortgage, index) => (
            <Link
              key={mortgage.id}
              href={mortgagePath(mortgage.id)}
              title={mortgage.name}
              style={{ width: `${share(mortgage.outstandingBalanceMinor)}%` }}
              className={`${DEBT_SHADES[index % DEBT_SHADES.length]} border-r border-paper hover:brightness-125`}
            />
          ))}
          <div className="flex flex-1 items-center justify-end px-3 text-sm whitespace-nowrap text-ink-soft tabular-nums">
            Equity{' '}
            <span className="ml-2 font-medium text-ink">
              <Chf minor={realEstate.equityMinor} fmt={fmt} />
            </span>
          </div>
        </div>
        {[FIRST_RANK_LTV, MAX_LTV].map((mark) => (
          <div
            key={mark}
            className="absolute -top-1 -bottom-5 border-l border-dashed border-ink-soft/60"
            style={{ left: `${mark * 100}%` }}
          >
            <span className="absolute bottom-0 left-1 text-[10px] text-muted">
              {mark === MAX_LTV ? '80%' : '⅔'}
            </span>
          </div>
        ))}
      </div>

      {mortgages.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No Mortgage secured on it.</p>
      ) : (
        <ul className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {mortgages.map((mortgage, index) => (
            <li key={mortgage.id}>
              <Link
                href={mortgagePath(mortgage.id)}
                className="flex items-center justify-between gap-3 rounded-md px-2 py-1 hover:bg-sunken"
              >
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className={`size-2.5 rounded-sm ${DEBT_SHADES[index % DEBT_SHADES.length]}`}
                  />
                  {mortgage.name}
                </span>
                <span className="tabular-nums">
                  <Chf minor={mortgage.outstandingBalanceMinor} fmt={fmt} abs />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
