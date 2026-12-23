'use client';

import type { ReactNode } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { RollingAmount } from '@/components/rolling-amount';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import { LOAN_TO_VALUE_TONE_CLASS, loanToValueTone } from '@/lib/mortgages/loan-to-value';
import { wholeChf } from '@/lib/real-estate/format';
import type { Figures } from './sections';

const MISSING = <span className="text-muted">—</span>;

interface FigureProps {
  id: string;
  label: string;
  children: ReactNode;
}

function Figure({ id, label, children }: FigureProps) {
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className={GROUP_LABEL_CLASS}>
        {label}
      </p>
      <p className="font-display text-xl">{children}</p>
    </div>
  );
}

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
    minor === null ? MISSING : <RollingAmount text={wholeChf(minor, fmt)} />;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
        <div role="group" aria-labelledby="equity" className="min-w-0">
          <p className="truncate text-sm text-muted">
            <span id="equity">Equity</span> · {subject}
          </p>
          <p className="font-display text-4xl sm:text-6xl">{chf(equityMinor)}</p>
        </div>
        <div className="grid grid-cols-2 gap-x-8 gap-y-3 sm:flex sm:flex-wrap">
          <Figure id="figure-value" label="Value">
            {chf(valueMinor)}
          </Figure>
          <Figure id="figure-outstanding" label="Outstanding balance">
            {chf(owedMinor)}
          </Figure>
          <Figure id="figure-net-debt" label="Net debt">
            {chf(netDebtMinor)}
          </Figure>
          <Figure id="figure-loan-to-value" label="Loan-to-value">
            <span className={LOAN_TO_VALUE_TONE_CLASS[loanToValueTone(loanToValue)]}>
              {loanToValue === null ? MISSING : <RollingAmount text={fmt.percent(loanToValue)} />}
            </span>
          </Figure>
        </div>
      </div>
      {(owedMinor === null || netDebtMinor === null) && (
        <p className="text-sm text-muted">No FX rate yet to convert every balance to CHF.</p>
      )}
    </div>
  );
}
