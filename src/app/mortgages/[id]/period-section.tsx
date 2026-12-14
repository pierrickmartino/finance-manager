import { FigureLink } from '@/app/analytics/card/figure-link';
import {
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  KEY_FIGURE_AMOUNT_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { presetLabel } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import type {
  MortgageFigure,
  MortgageFigureTotal,
  MortgagePeriod,
  TranchePeriod,
} from '@/server/services/mortgages';
import { mortgageDrillHref, type MortgageDrillRef } from '../view';

const CELL = 'px-3 py-2 text-left font-medium';
const NUMBER_CELL = 'px-3 py-2 text-right tabular-nums';

interface PeriodSectionProps {
  period: MortgagePeriod;
  fmt: Formatter;
}

interface PeriodFigureProps {
  id: string;
  label: string;
  figure: MortgageFigureTotal;
  href: string;
  /** Said when a Transaction has no rate to CHF yet. */
  noRate: string;
}

/** One figure of the Mortgage over the Period, in CHF, opening its Drill-down. */
function PeriodFigure({
  id,
  label,
  figure,
  href,
  noRate,
  fmt,
}: PeriodFigureProps & { fmt: Formatter }) {
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-1">
      <span id={id} className={GROUP_LABEL_CLASS}>
        {label}
      </span>
      <span className={KEY_FIGURE_AMOUNT_CLASS}>
        {figure.chfAmountMinor === null ? (
          <span className="text-muted">—</span>
        ) : (
          <FigureLink href={href}>
            {fmt.amount(figure.chfAmountMinor, { currency: BASE_CURRENCY })}
          </FigureLink>
        )}
      </span>
      {figure.chfAmountMinor === null && (
        <span className="text-sm text-muted">
          No FX rate yet to convert every {noRate} to {BASE_CURRENCY}.
        </span>
      )}
    </div>
  );
}

/** A rate in basis points as a percentage; a dash when there is none to show. */
function Rate({ basisPoints, fmt }: { basisPoints: number | null; fmt: Formatter }) {
  return basisPoints === null ? (
    <span className="text-muted">—</span>
  ) : (
    <>{fmt.amount(basisPoints)}%</>
  );
}

/** A Tranche's contract rate: its fixed rate, or SARON plus the bank's margin. */
function ContractRate({ tranche, fmt }: { tranche: TranchePeriod; fmt: Formatter }) {
  return (
    <>
      {tranche.rateType === 'saron' ? 'SARON + ' : ''}
      {fmt.amount(tranche.rateBasisPoints)}%
    </>
  );
}

/**
 * The Mortgage over the page's Period (GLOSSARY: Mortgage page): the Mortgage interest, and the
 * Debt reduction, the Principal repayments and the Indirect amortisation shown apart, in total and
 * per Tranche or Pledged 3a, each figure opening its Drill-down.
 */
export function PeriodSection({ period, fmt }: PeriodSectionProps) {
  const { id, preset, from, to, principalRepayments, mortgageInterest, indirectAmortisation } =
    period;
  const href = (ref: Omit<MortgageDrillRef, 'period'>) =>
    mortgageDrillHref(id, { period: preset, ...ref });
  const drill = (figure: MortgageFigure, trancheId?: string) => href({ figure, trancheId });
  const drillIndirect = (pledgedId?: string) => href({ figure: 'indirectAmortisation', pledgedId });

  return (
    <section aria-labelledby="over-period" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="over-period" className={SECTION_TITLE_CLASS}>
          {presetLabel(preset, to)}
        </h2>
        <p className="text-sm text-muted tabular-nums">
          {fmt.date(from)} – {fmt.date(to)}
        </p>
      </div>

      <div className="flex flex-wrap gap-x-10 gap-y-4">
        <PeriodFigure
          id="mortgage-interest"
          label="Mortgage interest"
          figure={mortgageInterest}
          href={drill('mortgageInterest')}
          noRate="interest payment"
          fmt={fmt}
        />
        {period.effectiveRateBasisPoints !== null && (
          <div role="group" aria-labelledby="effective-rate" className="flex flex-col gap-1">
            <span id="effective-rate" className={GROUP_LABEL_CLASS}>
              Effective rate
            </span>
            <span className={KEY_FIGURE_AMOUNT_CLASS}>
              <Rate basisPoints={period.effectiveRateBasisPoints} fmt={fmt} />
            </span>
          </div>
        )}
      </div>

      <section aria-labelledby="debt-reduction" className="flex flex-col gap-3">
        <h3 id="debt-reduction" className={GROUP_LABEL_CLASS}>
          Debt reduction
        </h3>
        <div className="flex flex-wrap gap-x-10 gap-y-4">
          <PeriodFigure
            id="principal-repayments"
            label="Principal repayments"
            figure={principalRepayments}
            href={drill('principalRepayments')}
            noRate="repayment"
            fmt={fmt}
          />
          <PeriodFigure
            id="indirect-amortisation"
            label="Indirect amortisation"
            figure={indirectAmortisation}
            href={drillIndirect()}
            noRate="contribution"
            fmt={fmt}
          />
        </div>
      </section>

      {period.tranches.length > 0 && (
        <div className={`${CARD_CLASS} overflow-x-auto`}>
          <table aria-label="Tranches over the Period" className="w-full text-sm">
            <thead className="border-b border-rule text-muted">
              <tr>
                <th className={CELL}>Tranche</th>
                <th className={`${CELL} text-right`}>Mortgage interest</th>
                <th className={`${CELL} text-right`}>Principal repayments</th>
                <th className={`${CELL} text-right`}>Contract rate</th>
                <th className={`${CELL} text-right`}>Effective rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {period.tranches.map((tranche) => (
                <tr key={tranche.accountId}>
                  <td className="px-3 py-2 font-medium">{tranche.accountName}</td>
                  <td className={NUMBER_CELL}>
                    <FigureLink href={drill('mortgageInterest', tranche.accountId)}>
                      {fmt.amount(tranche.mortgageInterest.amountMinor, {
                        currency: tranche.currency,
                      })}
                    </FigureLink>
                  </td>
                  <td className={NUMBER_CELL}>
                    <FigureLink href={drill('principalRepayments', tranche.accountId)}>
                      {fmt.amount(tranche.principalRepayments.amountMinor, {
                        currency: tranche.currency,
                      })}
                    </FigureLink>
                  </td>
                  <td className={NUMBER_CELL}>
                    <ContractRate tranche={tranche} fmt={fmt} />
                  </td>
                  <td className={NUMBER_CELL}>
                    <Rate basisPoints={tranche.effectiveRateBasisPoints} fmt={fmt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {period.pledged.length > 0 && (
        <div className={`${CARD_CLASS} overflow-x-auto`}>
          <table aria-label="Pledged 3a over the Period" className="w-full text-sm">
            <thead className="border-b border-rule text-muted">
              <tr>
                <th className={CELL}>3a Account</th>
                <th className={`${CELL} text-right`}>Indirect amortisation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {period.pledged.map((account) => (
                <tr key={account.accountId}>
                  <td className="px-3 py-2 font-medium">{account.accountName}</td>
                  <td className={NUMBER_CELL}>
                    <FigureLink href={drillIndirect(account.accountId)}>
                      {fmt.amount(account.indirectAmortisation.amountMinor, {
                        currency: account.currency,
                      })}
                    </FigureLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
