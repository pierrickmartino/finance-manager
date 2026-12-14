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
  PledgedPeriod,
  TranchePeriod,
} from '@/server/services/mortgages';
import { mortgageDrillHref, type MortgageDrillRef } from '../view';
import { ContractRate, HEAD_CELL, NUMBER_CELL, NUMBER_HEAD_CELL, Rate } from './table-cells';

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

/**
 * The Mortgage over the page's Period (GLOSSARY: Mortgage page): the Mortgage interest, and the
 * Debt reduction, the Principal repayments and the Indirect amortisation shown apart, in total and
 * per Tranche or Pledged 3a, each figure opening its Drill-down.
 */
export function PeriodSection({ period, fmt }: PeriodSectionProps) {
  const { id, preset, from, to } = period;
  const href = (ref: Omit<MortgageDrillRef, 'period'>) =>
    mortgageDrillHref(id, { period: preset, ...ref });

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
      <InterestFigures period={period} href={href} fmt={fmt} />
      <DebtReduction period={period} href={href} fmt={fmt} />
      {period.tranches.length > 0 && (
        <TranchePeriodTable tranches={period.tranches} href={href} fmt={fmt} />
      )}
      {period.pledged.length > 0 && (
        <PledgedPeriodTable pledged={period.pledged} href={href} fmt={fmt} />
      )}
    </section>
  );
}

/** A figure's Drill-down over the page's Period. */
type DrillHref = (ref: Omit<MortgageDrillRef, 'period'>) => string;

interface PeriodPartProps {
  period: MortgagePeriod;
  href: DrillHref;
  fmt: Formatter;
}

/** The Mortgage interest over the Period, and the Effective rate when the Mortgage owed anything. */
function InterestFigures({ period, href, fmt }: PeriodPartProps) {
  return (
    <div className="flex flex-wrap gap-x-10 gap-y-4">
      <PeriodFigure
        id="mortgage-interest"
        label="Mortgage interest"
        figure={period.mortgageInterest}
        href={href({ figure: 'mortgageInterest' })}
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
  );
}

/** The Debt reduction: the Principal repayments and the Indirect amortisation, shown apart. */
function DebtReduction({ period, href, fmt }: PeriodPartProps) {
  return (
    <section aria-labelledby="debt-reduction" className="flex flex-col gap-3">
      <h3 id="debt-reduction" className={GROUP_LABEL_CLASS}>
        Debt reduction
      </h3>
      <div className="flex flex-wrap gap-x-10 gap-y-4">
        <PeriodFigure
          id="principal-repayments"
          label="Principal repayments"
          figure={period.principalRepayments}
          href={href({ figure: 'principalRepayments' })}
          noRate="repayment"
          fmt={fmt}
        />
        <PeriodFigure
          id="indirect-amortisation"
          label="Indirect amortisation"
          figure={period.indirectAmortisation}
          href={href({ figure: 'indirectAmortisation' })}
          noRate="contribution"
          fmt={fmt}
        />
      </div>
    </section>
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
    <div className={`${CARD_CLASS} overflow-x-auto`}>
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
            <TranchePeriodRow key={tranche.accountId} tranche={tranche} href={href} fmt={fmt} />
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
  const drill = (figure: MortgageFigure) => href({ figure, trancheId: tranche.accountId });
  return (
    <tr>
      <td className="px-3 py-2 font-medium">{tranche.accountName}</td>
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
    <div className={`${CARD_CLASS} overflow-x-auto`}>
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
