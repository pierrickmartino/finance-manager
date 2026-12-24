'use client';

import { KeyFigure, KeyFigures } from '@/components/key-figures';
import { TotalAmount } from '@/components/total-amount';
import { useFormatter } from '@/components/formatter-provider';
import { RollingAmount } from '@/components/rolling-amount';
import { LOAN_TO_VALUE_TONE_CLASS, loanToValueTone } from '@/lib/mortgages/loan-to-value';
import type { Figures } from './sections';

const MISSING = <span className="text-muted">—</span>;

interface PageFiguresProps {
  figures: Figures;
  /** What they are of: the open Real Estate's name, or every one. */
  subject: string;
}

/** The Equity the page leads with, and what it comes from. Their digits roll from one to another. */
export function PageFigures({ figures, subject }: PageFiguresProps) {
  const fmt = useFormatter();
  const { valueMinor, owedMinor, equityMinor, netDebtMinor, loanToValue } = figures;
  const chf = (minor: number | null) =>
    minor === null ? MISSING : <TotalAmount minor={minor} fmt={fmt} isRolling />;
  return (
    <div className="flex flex-col gap-2">
      <KeyFigures>
        <KeyFigure id="equity" label="Equity" note={subject}>
          {chf(equityMinor)}
        </KeyFigure>
        <KeyFigure id="figure-value" label="Value">
          {chf(valueMinor)}
        </KeyFigure>
        <KeyFigure id="figure-outstanding" label="Outstanding balance">
          {chf(owedMinor)}
        </KeyFigure>
        <KeyFigure id="figure-net-debt" label="Net debt">
          {chf(netDebtMinor)}
        </KeyFigure>
        <KeyFigure id="figure-loan-to-value" label="Loan-to-value">
          <span className={LOAN_TO_VALUE_TONE_CLASS[loanToValueTone(loanToValue)]}>
            {loanToValue === null ? MISSING : <RollingAmount text={fmt.percent(loanToValue)} />}
          </span>
        </KeyFigure>
      </KeyFigures>
      {(owedMinor === null || netDebtMinor === null) && (
        <p className="text-sm text-muted">No FX rate yet to convert every balance to CHF.</p>
      )}
    </div>
  );
}
