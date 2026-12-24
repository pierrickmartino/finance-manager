import { FigureLink } from '@/app/analytics/card/figure-link';
import { CARD_CLASS, GROUP_LABEL_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { presetLabel } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import { BASE_CURRENCY } from '@/lib/currency';
import type {
  MortgageFigure,
  MortgageFigureTotal,
  MortgagePeriod,
  PledgedPeriod,
  TranchePeriod,
} from '@/server/services/mortgages';
import { mortgageDrillHref, type MortgageDrillRef } from '../view';
import { HEAD_CELL, NUMBER_CELL, NUMBER_HEAD_CELL } from '@/components/table-cells';
import { ContractRate, Rate } from './table-cells';

interface PeriodSectionProps {
  period: MortgagePeriod;
  fmt: Formatter;
}

/** A figure's Drill-down over the page's Period. */
type DrillHref = (ref: Omit<MortgageDrillRef, 'period'>) => string;

const drillHrefOf =
  ({ id, preset }: MortgagePeriod): DrillHref =>
  (ref) =>
    mortgageDrillHref(id, { period: preset, ...ref });

interface PeriodLineProps {
  id: string;
  label: string;
  figure: MortgageFigureTotal;
  href: string;
  /** Said when a Transaction has no rate to CHF yet. */
  noRate: string;
  fmt: Formatter;
}

/** One figure of the Mortgage over the Period, in CHF, as a ruled line opening its Drill-down. */
function PeriodLine({ id, label, figure, href, noRate, fmt }: PeriodLineProps) {
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col border-t border-rule py-2">
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <span id={id}>{label}</span>
        <span className="tabular-nums">
          {figure.chfAmountMinor === null ? (
            <span className="text-muted">—</span>
          ) : (
            <FigureLink href={href}>
              {fmt.amount(figure.chfAmountMinor, { currency: BASE_CURRENCY })}
            </FigureLink>
          )}
        </span>
      </div>
      {figure.chfAmountMinor === null && (
        <span className="text-xs text-muted">
          No FX rate yet to convert every {noRate} to {BASE_CURRENCY}.
        </span>
      )}
    </div>
  );
}

/**
 * The Mortgage over the page's Period (GLOSSARY: Mortgage page), as ruled lines: the Mortgage
 * interest, then the Debt reduction, the Principal repayments and the Indirect amortisation
 * shown apart, each figure opening its Drill-down.
 */
export function PeriodSection({ period, fmt }: PeriodSectionProps) {
  const { preset, from, to } = period;
  const href = drillHrefOf(period);
  return (
    <section aria-labelledby="over-period" className="flex flex-col">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pb-2">
        <h2 id="over-period" className={SECTION_TITLE_CLASS}>
          {presetLabel(preset, to)}
        </h2>
        <p className="text-xs text-muted tabular-nums">
          {fmt.date(from)} – {fmt.date(to)}
        </p>
      </div>
      <PeriodLine
        id="mortgage-interest"
        label="Mortgage interest"
        figure={period.mortgageInterest}
        href={href({ figure: 'mortgageInterest' })}
        noRate="interest payment"
        fmt={fmt}
      />
      <section aria-labelledby="debt-reduction" className="flex flex-col pt-4">
        <h3 id="debt-reduction" className={`${GROUP_LABEL_CLASS} pb-1`}>
          Debt reduction
        </h3>
        <PeriodLine
          id="principal-repayments"
          label="Principal repayments"
          figure={period.principalRepayments}
          href={href({ figure: 'principalRepayments' })}
          noRate="repayment"
          fmt={fmt}
        />
        <PeriodLine
          id="indirect-amortisation"
          label="Indirect amortisation"
          figure={period.indirectAmortisation}
          href={href({ figure: 'indirectAmortisation' })}
          noRate="contribution"
          fmt={fmt}
        />
      </section>
    </section>
  );
}

/** Each Tranche and Pledged 3a over the Period, its figures opening their Drill-downs. */
export function PeriodBreakdown({ period, fmt }: PeriodSectionProps) {
  const href = drillHrefOf(period);
  if (period.tranches.length === 0 && period.pledged.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      {period.tranches.length > 0 && (
        <TranchePeriodTable tranches={period.tranches} href={href} fmt={fmt} />
      )}
      {period.pledged.length > 0 && (
        <PledgedPeriodTable pledged={period.pledged} href={href} fmt={fmt} />
      )}
    </div>
  );
}

interface TranchePeriodTableProps {
  tranches: readonly TranchePeriod[];
  href: DrillHref;
  fmt: Formatter;
}

/** Each Tranche over the Period, its figures opening their Drill-downs. */
function TranchePeriodTable({ tranches, href, fmt }: TranchePeriodTableProps) {
  return (
    <div className={`${CARD_CLASS} relative overflow-x-auto`}>
      <table aria-label="Tranches over the Period" className="w-full text-sm">
        <thead className="border-b border-rule">
          <tr>
            <th className={HEAD_CELL}>Tranche</th>
            <th className={NUMBER_HEAD_CELL}>Mortgage interest</th>
            <th className={NUMBER_HEAD_CELL}>Principal repayments</th>
            <th className={NUMBER_HEAD_CELL}>Contract rate</th>
            <th className={NUMBER_HEAD_CELL}>Effective rate</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {tranches.map((tranche) => (
            <TranchePeriodRow key={tranche.id} tranche={tranche} href={href} fmt={fmt} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface TranchePeriodRowProps {
  tranche: TranchePeriod;
  href: DrillHref;
  fmt: Formatter;
}

function TranchePeriodRow({ tranche, href, fmt }: TranchePeriodRowProps) {
  const drill = (figure: MortgageFigure) => href({ figure, trancheId: tranche.id });
  return (
    <tr>
      <td className="px-3 py-2 font-medium">{tranche.name}</td>
      <td className={NUMBER_CELL}>
        <FigureLink href={drill('mortgageInterest')}>
          {fmt.amount(tranche.mortgageInterest.amountMinor, { currency: tranche.currency })}
        </FigureLink>
      </td>
      <td className={NUMBER_CELL}>
        <FigureLink href={drill('principalRepayments')}>
          {fmt.amount(tranche.principalRepayments.amountMinor, { currency: tranche.currency })}
        </FigureLink>
      </td>
      <td className={NUMBER_CELL}>
        <ContractRate tranche={tranche} fmt={fmt} />
      </td>
      <td className={NUMBER_CELL}>
        <Rate basisPoints={tranche.effectiveRateBasisPoints} fmt={fmt} />
      </td>
    </tr>
  );
}

interface PledgedPeriodTableProps {
  pledged: readonly PledgedPeriod[];
  href: DrillHref;
  fmt: Formatter;
}

/** Each Pledged 3a's Indirect amortisation over the Period, opening its Drill-down. */
function PledgedPeriodTable({ pledged, href, fmt }: PledgedPeriodTableProps) {
  return (
    <div className={`${CARD_CLASS} relative overflow-x-auto`}>
      <table aria-label="Pledged 3a over the Period" className="w-full text-sm">
        <thead className="border-b border-rule">
          <tr>
            <th className={HEAD_CELL}>3a Account</th>
            <th className={NUMBER_HEAD_CELL}>Indirect amortisation</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {pledged.map((account) => (
            <tr key={account.accountId}>
              <td className="px-3 py-2 font-medium">{account.accountName}</td>
              <td className={NUMBER_CELL}>
                <FigureLink
                  href={href({ figure: 'indirectAmortisation', pledgedId: account.accountId })}
                >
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
  );
}
