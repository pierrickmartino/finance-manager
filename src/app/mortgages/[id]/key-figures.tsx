import type { ReactNode } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { GROUP_LABEL_CLASS, KEY_FIGURE_AMOUNT_CLASS } from '@/components/surface';
import { presetLabel } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import { nextMaturity } from '@/lib/mortgages/timeline';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import type { MortgagePeriod, MortgageSummary } from '@/server/services/mortgages';
import { timeLeftLabel } from '../view';
import { Rate } from './table-cells';

interface KeyFigureProps {
  id: string;
  label: string;
  /** Said under the figure. */
  note: string | null;
  children: ReactNode;
}

/** One of the Mortgage's key figures: a group, not a landmark, as Analytics' are. */
function KeyFigure({ id, label, note, children }: KeyFigureProps) {
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-1 lg:px-5 lg:first:pl-0"
    >
      <span id={id} className={GROUP_LABEL_CLASS}>
        {label}
      </span>
      <span className={KEY_FIGURE_AMOUNT_CLASS}>{children}</span>
      {note && (
        <span title={note} className="truncate text-xs text-muted">
          {note}
        </span>
      )}
    </div>
  );
}

const MISSING = <span className="text-muted">—</span>;

interface KeyFiguresProps {
  summary: MortgageSummary;
  period: MortgagePeriod;
  fmt: Formatter;
}

/**
 * The Mortgage's key figures in one ruled row (GLOSSARY: Mortgage page): the Outstanding balance,
 * linking to the Tranches, the Net debt, to the Pledged 3a, the Effective rate over the page's
 * Period, and the time left to the next Maturity date of an open Tranche.
 */
export function KeyFigures({ summary, period, fmt }: KeyFiguresProps) {
  const chf = (minor: number | null) =>
    minor === null ? MISSING : fmt.amount(minor, { currency: BASE_CURRENCY });
  const noRate = (minor: number | null, note: string) =>
    minor === null ? `No FX rate yet to convert every balance to ${BASE_CURRENCY}.` : note;
  const open = summary.tranches.filter((tranche) => !tranche.isClosed).length;
  const next = nextMaturity(summary.tranches, summary.date);
  return (
    <div className="grid grid-cols-2 gap-y-4 border-y border-rule py-4 lg:grid-cols-4 lg:divide-x lg:divide-rule">
      <KeyFigure
        id="outstanding-balance"
        label="Outstanding balance"
        note={noRate(
          summary.outstandingBalanceMinor,
          `${open} open Tranche${open === 1 ? '' : 's'}`,
        )}
      >
        <FigureLink href="#tranches">{chf(summary.outstandingBalanceMinor)}</FigureLink>
      </KeyFigure>
      <KeyFigure
        id="net-debt"
        label="Net debt"
        note={noRate(summary.netDebtMinor, 'Less the Pledged 3a balances')}
      >
        <FigureLink href="#pledged">{chf(summary.netDebtMinor)}</FigureLink>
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
    </div>
  );
}
