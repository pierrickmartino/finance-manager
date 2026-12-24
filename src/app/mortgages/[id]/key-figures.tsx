import { owedOf } from '@/lib/mortgages/owed';
import { KeyFigure, KeyFigures } from '@/components/key-figures';
import { TotalAmount } from '@/components/total-amount';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { presetLabel } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import { nextMaturity } from '@/lib/mortgages/timeline';
import { BASE_CURRENCY } from '@/lib/currency';
import type { MortgagePeriod, MortgageSummary } from '@/server/services/mortgages';
import { timeLeftLabel } from '../view';
import { Rate } from './table-cells';

const MISSING = <span className="text-muted">—</span>;

interface MortgageFiguresProps {
  summary: MortgageSummary;
  period: MortgagePeriod;
  fmt: Formatter;
}

/**
 * The Mortgage's key figures in one ruled row (GLOSSARY: Mortgage page): the Outstanding balance,
 * linking to the Tranches, the Net debt, to the Pledged 3a, the Effective rate over the page's
 * Period, and the time left to the next Maturity date of an open Tranche.
 */
export function MortgageFigures({ summary, period, fmt }: MortgageFiguresProps) {
  // Stored below zero, as every loan's balance; under a label saying it is owed it reads positive.
  const owed = (minor: number | null) =>
    minor === null ? MISSING : <TotalAmount minor={owedOf(minor)} fmt={fmt} />;
  const noRate = (minor: number | null, note: string) =>
    minor === null ? `No FX rate yet to convert every balance to ${BASE_CURRENCY}.` : note;
  const open = summary.tranches.filter((tranche) => !tranche.isClosed).length;
  const next = nextMaturity(summary.tranches, summary.date);
  return (
    <KeyFigures>
      <KeyFigure
        id="outstanding-balance"
        label="Outstanding balance"
        note={noRate(
          summary.outstandingBalanceMinor,
          `${open} open Tranche${open === 1 ? '' : 's'}`,
        )}
      >
        <FigureLink href="#tranches">{owed(summary.outstandingBalanceMinor)}</FigureLink>
      </KeyFigure>
      <KeyFigure
        id="net-debt"
        label="Net debt"
        note={noRate(summary.netDebtMinor, 'Less the Pledged 3a balances')}
      >
        <FigureLink href="#pledged">{owed(summary.netDebtMinor)}</FigureLink>
      </KeyFigure>
      <KeyFigure
        id="effective-rate"
        label="Effective rate"
        note={presetLabel(period.preset, period.to)}
      >
        {period.effectiveRateBasisPoints === null ? (
          MISSING
        ) : (
          <Rate basisPoints={period.effectiveRateBasisPoints} fmt={fmt} />
        )}
      </KeyFigure>
      <KeyFigure
        id="next-maturity"
        label="Next maturity"
        note={next?.maturityDate ? `${next.name} · ${fmt.date(next.maturityDate)}` : null}
      >
        {next ? timeLeftLabel(next, summary.date) : MISSING}
      </KeyFigure>
    </KeyFigures>
  );
}
