// PROTOTYPE — throwaway. Variant C, "Runway": the page is about what comes due. A callout for
// the next Maturity date, then every open Tranche of every Mortgage on one shared year axis,
// grouped by Mortgage. Real Estate shrinks to a compact side list; creating sits under it.

import Link from 'next/link';
import {
  BADGE_CLASS,
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  PAGE_TITLE_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import {
  axisPercent,
  nextMaturity,
  timelineAxis,
  trancheSpan,
  yearTicks,
} from '@/lib/mortgages/timeline';
import { realEstatePath } from '@/lib/real-estate/links';
import { CreateMortgageForm } from '../mortgage-forms';
import { CreateRealEstateForm } from '../real-estate/real-estate-forms';
import { mortgagePath, timeLeftLabel } from '../view';
import { Bp, Chf, ltvTone, Pct } from './bits';
import { openTranches, type VariantProps } from './data';

export const VARIANT_C_NAME = 'Runway';

/** Within this many months a Maturity date asks for a refinancing decision. */
const DECISION_MONTHS = 12;

export function VariantC({ data }: VariantProps) {
  const { fmt, date } = data;
  const all = data.mortgages.flatMap((mortgage) =>
    openTranches(mortgage).map((tranche) => ({ ...tranche, mortgage })),
  );
  const axis = timelineAxis(all, date);
  const ticks = yearTicks(axis);
  const todayLeft = axisPercent(axis, date);
  const next = nextMaturity(all, date);
  const dueSoon = all.filter(
    (tranche) =>
      tranche.monthsLeft !== null &&
      tranche.monthsLeft < DECISION_MONTHS &&
      tranche.maturityDate! > date,
  );

  return (
    <section className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <h1 className={PAGE_TITLE_CLASS}>Mortgages</h1>

        {next ? (
          <div
            className={`flex flex-wrap items-end justify-between gap-4 rounded-lg border px-5 py-4 ${
              dueSoon.length > 0 ? 'border-warning-rule bg-warning-tint' : 'border-rule bg-surface'
            }`}
          >
            <div className="flex flex-col gap-1">
              <span className={GROUP_LABEL_CLASS}>Next Maturity date</span>
              <span className={HEADLINE_AMOUNT_CLASS}>{timeLeftLabel(next, date)}</span>
              <span className="text-sm text-ink-soft">
                {next.name} of{' '}
                <Link href={mortgagePath(next.mortgage.id)} className="underline">
                  {next.mortgage.name}
                </Link>{' '}
                · {fmt.date(next.maturityDate!)}
              </span>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className={GROUP_LABEL_CLASS}>To refinance</span>
              <span className={HEADLINE_AMOUNT_CLASS}>
                <Chf minor={next.chfBalanceMinor} fmt={fmt} abs />
              </span>
              <span className="text-sm text-ink-soft">
                at <Bp basisPoints={next.rateBasisPoints} fmt={fmt} /> today
              </span>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">No open Tranche has a Maturity date ahead.</p>
        )}

        <section aria-labelledby="runway" className={`${CARD_CLASS} flex flex-col gap-1 p-4`}>
          <h2 id="runway" className={`${SECTION_TITLE_CLASS} mb-3`}>
            Open Tranches
          </h2>
          <div className="relative mr-12 ml-48 h-5 text-xs text-muted">
            {ticks.map((year) => (
              <span
                key={year}
                className="absolute -translate-x-1/2 tabular-nums"
                style={{ left: `${axisPercent(axis, `${year}-01-01`)}%` }}
              >
                {year}
              </span>
            ))}
          </div>
          {data.mortgages.map((mortgage) => {
            const tranches = openTranches(mortgage);
            if (tranches.length === 0) return null;
            return (
              <div key={mortgage.id} className="border-t border-rule py-2">
                <Link
                  href={mortgagePath(mortgage.id)}
                  className="mb-1 flex items-baseline justify-between text-sm font-medium hover:underline"
                >
                  {mortgage.name}
                  <span className="text-xs font-normal text-muted tabular-nums">
                    <Chf minor={mortgage.outstandingBalanceMinor} fmt={fmt} abs />
                  </span>
                </Link>
                {tranches.map((tranche) => {
                  const span = trancheSpan(axis, tranche, date);
                  const isSoon = dueSoon.some((soon) => soon.id === tranche.id);
                  return (
                    <div key={tranche.id} className="flex items-center gap-2 py-0.5 text-xs">
                      <span className="w-46 truncate text-ink-soft" title={tranche.name}>
                        {tranche.name}
                      </span>
                      <div className="relative mr-12 h-5 flex-1">
                        {ticks.map((year) => (
                          <span
                            key={year}
                            aria-hidden
                            className="absolute inset-y-0 border-l border-rule"
                            style={{ left: `${axisPercent(axis, `${year}-01-01`)}%` }}
                          />
                        ))}
                        <div
                          className={`absolute inset-y-0.5 rounded-sm ${
                            tranche.rateType === 'saron' ? 'bg-ramp-4/40' : 'bg-ramp-2/30'
                          } ${isSoon ? 'ring-1 ring-warning' : ''}`}
                          style={{ left: `${span.leftPercent}%`, width: `${span.widthPercent}%` }}
                          title={
                            tranche.maturityDate
                              ? fmt.date(tranche.maturityDate)
                              : 'No Maturity date'
                          }
                        >
                          <div
                            className={
                              tranche.rateType === 'saron' ? 'h-full bg-ramp-4' : 'h-full bg-ramp-2'
                            }
                            style={{ width: `${span.elapsedPercent}%` }}
                          />
                          <span className="absolute inset-y-0 left-full ml-1.5 flex items-center font-medium text-ink-soft tabular-nums">
                            <Bp basisPoints={tranche.rateBasisPoints} fmt={fmt} />
                          </span>
                        </div>
                        <span
                          aria-hidden
                          className="absolute -inset-y-1 border-l-2 border-accent"
                          style={{ left: `${todayLeft}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
          <p className="mt-2 flex gap-4 text-xs text-muted">
            <span className="flex items-center gap-1">
              <span className="size-2.5 rounded-sm bg-ramp-2" /> Fixed
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2.5 rounded-sm bg-ramp-4" /> SARON (margin shown)
            </span>
            <span className="flex items-center gap-1">
              <span className="h-3 border-l-2 border-accent" /> Today
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2.5 rounded-sm ring-1 ring-warning" /> Matures within{' '}
              {DECISION_MONTHS} months
            </span>
          </p>
        </section>
      </div>

      <aside className="flex flex-col gap-6">
        <section className="flex flex-col gap-2">
          <h2 className={SECTION_TITLE_CLASS}>Real Estate</h2>
          <ul className={`${CARD_CLASS} divide-y divide-rule text-sm`}>
            {data.realEstate.map((item) => (
              <li key={item.id}>
                <Link
                  href={realEstatePath(item.id)}
                  className="flex flex-col gap-0.5 px-3 py-2 hover:bg-sunken"
                >
                  <span className="flex items-center justify-between gap-2 font-medium">
                    {item.name}
                    {item.isSold && <span className={BADGE_CLASS.neutral}>Sold</span>}
                  </span>
                  <span className="flex justify-between text-xs text-muted tabular-nums">
                    <Chf minor={item.valueMinor} fmt={fmt} />
                    <span className={ltvTone(item.loanToValue)}>
                      LTV <Pct share={item.loanToValue} fmt={fmt} />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <details className="flex flex-col gap-2">
          <summary className="cursor-pointer text-sm font-medium">New Real Estate</summary>
          <div className="pt-2">
            <CreateRealEstateForm />
          </div>
        </details>
        <details className="flex flex-col gap-2">
          <summary className="cursor-pointer text-sm font-medium">New Mortgage</summary>
          <div className="pt-2">
            <CreateMortgageForm realEstate={data.realEstate} />
          </div>
        </details>
      </aside>
    </section>
  );
}
