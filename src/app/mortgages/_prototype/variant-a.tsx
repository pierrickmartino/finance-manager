// PROTOTYPE — throwaway. Variant A, "Ledger": one dense table, Real Estate rows with their
// Mortgages nested under them, every figure in a column; creating moves behind two disclosures.

import Link from 'next/link';
import {
  BADGE_CLASS,
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  PAGE_TITLE_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@/components/surface';
import { realEstatePath } from '@/lib/real-estate/links';
import { CreateMortgageForm } from '../mortgage-forms';
import { CreateRealEstateForm } from '../real-estate/real-estate-forms';
import { mortgagePath, timeLeftLabel } from '../view';
import { Bp, Chf, ltvTone, Missing, Pct } from './bits';
import {
  groupByRealEstate,
  nextOpenMaturity,
  openTranches,
  totalsOf,
  weightedRateBasisPoints,
  type VariantProps,
} from './data';

export const VARIANT_A_NAME = 'Ledger';

const TH = `${GROUP_LABEL_CLASS} px-3 py-2 text-right font-medium first:text-left`;
const TD = 'px-3 py-2 text-right tabular-nums first:text-left';

export function VariantA({ data }: VariantProps) {
  const { fmt, date } = data;
  const totals = totalsOf(data);
  const groups = groupByRealEstate(data);
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className={PAGE_TITLE_CLASS}>Mortgages</h1>
          <p className="text-sm text-muted">
            {data.realEstate.length} Real Estate · {data.mortgages.length} Mortgages · on{' '}
            {fmt.date(date)}
          </p>
        </div>
        <div className="flex gap-2">
          <details className="group relative">
            <summary className={`${SECONDARY_BUTTON_CLASS} cursor-pointer list-none`}>
              New Real Estate
            </summary>
            <div className={`${CARD_CLASS} absolute right-0 z-10 mt-2 w-96 p-4`}>
              <CreateRealEstateForm />
            </div>
          </details>
          <details className="group relative">
            <summary className={`${SECONDARY_BUTTON_CLASS} cursor-pointer list-none`}>
              New Mortgage
            </summary>
            <div className={`${CARD_CLASS} absolute right-0 z-10 mt-2 w-96 p-4`}>
              <CreateMortgageForm realEstate={data.realEstate} />
            </div>
          </details>
        </div>
      </header>

      <div className={`${CARD_CLASS} overflow-x-auto`}>
        <table className="w-full min-w-[56rem] text-sm">
          <thead className="border-b border-rule">
            <tr>
              <th className={TH}>Real Estate / Mortgage</th>
              <th className={TH}>Value</th>
              <th className={TH}>Outstanding</th>
              <th className={TH}>Net debt</th>
              <th className={TH}>Equity</th>
              <th className={TH}>LTV</th>
              <th className={TH}>Rate</th>
              <th className={TH}>Next Maturity</th>
            </tr>
          </thead>
          {groups.map(({ realEstate, mortgages }) => (
            <tbody key={realEstate?.id ?? 'unsecured'} className="border-b border-rule">
              <tr className="bg-sunken/50">
                <td className={`${TD} font-medium`}>
                  {realEstate ? (
                    <Link href={realEstatePath(realEstate.id)} className="hover:underline">
                      {realEstate.name}
                    </Link>
                  ) : (
                    <span className="text-muted">Not secured on any Real Estate</span>
                  )}
                  {realEstate?.isSold && (
                    <span className={`${BADGE_CLASS.neutral} ml-2`}>Sold</span>
                  )}
                </td>
                <td className={`${TD} font-medium`}>
                  {realEstate ? <Chf minor={realEstate.valueMinor} fmt={fmt} /> : <Missing />}
                </td>
                <td className={TD}>
                  {realEstate ? (
                    <Chf
                      minor={
                        realEstate.equityMinor === null
                          ? null
                          : realEstate.equityMinor - realEstate.valueMinor
                      }
                      fmt={fmt}
                      abs
                    />
                  ) : (
                    <Missing />
                  )}
                </td>
                <td className={TD} />
                <td className={`${TD} font-medium`}>
                  {realEstate ? <Chf minor={realEstate.equityMinor} fmt={fmt} /> : <Missing />}
                </td>
                <td className={`${TD} font-medium ${ltvTone(realEstate?.loanToValue ?? null)}`}>
                  <Pct share={realEstate?.loanToValue ?? null} fmt={fmt} />
                </td>
                <td className={TD} />
                <td className={TD} />
              </tr>
              {mortgages.length === 0 && (
                <tr>
                  <td colSpan={8} className={`${TD} pl-8 text-muted`}>
                    No Mortgage secured on it.
                  </td>
                </tr>
              )}
              {mortgages.map((mortgage) => {
                const open = openTranches(mortgage);
                const next = nextOpenMaturity(mortgage);
                return (
                  <tr key={mortgage.id} className="hover:bg-sunken">
                    <td className={`${TD} pl-8`}>
                      <Link href={mortgagePath(mortgage.id)} className="hover:underline">
                        {mortgage.name}
                      </Link>
                      <span className="ml-2 text-xs text-muted">
                        {open.length} open Tranche{open.length === 1 ? '' : 's'}
                      </span>
                    </td>
                    <td className={TD} />
                    <td className={TD}>
                      <Chf minor={mortgage.outstandingBalanceMinor} fmt={fmt} abs />
                    </td>
                    <td className={TD}>
                      <Chf minor={mortgage.netDebtMinor} fmt={fmt} abs />
                    </td>
                    <td className={TD} />
                    <td className={TD} />
                    <td className={TD}>
                      <Bp basisPoints={weightedRateBasisPoints(open)} fmt={fmt} />
                    </td>
                    <td className={TD}>
                      {next ? (
                        <span title={next.name}>
                          {fmt.date(next.maturityDate!)}
                          <span className="ml-2 text-xs text-muted">
                            {timeLeftLabel(next, date)}
                          </span>
                        </span>
                      ) : (
                        <Missing />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
          <tfoot>
            <tr className="font-semibold">
              <td className={TD}>Total</td>
              <td className={TD}>
                <Chf minor={totals.valueMinor} fmt={fmt} />
              </td>
              <td className={TD}>
                <Chf minor={totals.outstandingMinor} fmt={fmt} abs />
              </td>
              <td className={TD}>
                <Chf minor={totals.netDebtMinor} fmt={fmt} abs />
              </td>
              <td className={TD}>
                <Chf minor={totals.equityMinor} fmt={fmt} />
              </td>
              <td className={`${TD} ${ltvTone(totals.loanToValue)}`}>
                <Pct share={totals.loanToValue} fmt={fmt} />
              </td>
              <td className={TD}>
                <Bp
                  basisPoints={weightedRateBasisPoints(data.mortgages.flatMap(openTranches))}
                  fmt={fmt}
                />
              </td>
              <td className={TD} />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-xs text-muted">
        LTV in amber above two thirds (first rank), in red above 80%. Rate: contract rate weighted
        by balance; SARON Tranches count their margin only.
      </p>
    </section>
  );
}
