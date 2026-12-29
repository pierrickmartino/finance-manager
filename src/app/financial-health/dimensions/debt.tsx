'use client';

import type { ReactElement } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { GoLink } from '@/components/links';
import type { MortgageRisk } from '@/lib/financial-health/debt';
import type { DebtDimension } from '@/lib/financial-health/indicator';
import { Figure } from '../figure';
import { DimensionSection, type DimensionProps } from '../dimension-section';

/** What a rise in rates assumes, how much of the debt it would reach now, and where to try one. */
function RateRiseNote({ risk: { saron, rateStressHref } }: { risk: MortgageRisk }) {
  const fmt = useFormatter();
  const inSaron =
    saron &&
    (saron.amount > 0 ? (
      <>
        <Figure value={{ unit: 'chf', amount: saron.amount }} fmt={fmt} /> of it (
        {fmt.percent(saron.share)}) is in SARON Tranches today.
      </>
    ) : (
      'None of it is in SARON Tranches today.'
    ));
  return (
    <div className="mt-3 flex flex-col items-start gap-2 text-sm text-muted">
      <p>
        Interest sensitivity and Rate headroom both assume the whole Outstanding balance is repriced
        at once. {inSaron} Neither is an affordability check.
      </p>
      <GoLink href={rateStressHref}>Try a rate in the Rate stress test</GoLink>
    </div>
  );
}

/** Financial health's Debt and financing, with what its figures of a rise in rates assume. */
export function DebtSection({ dimension, insights }: DimensionProps<DebtDimension>): ReactElement {
  const { mortgageRisk } = dimension;
  return (
    <DimensionSection dimension={dimension} insights={insights}>
      {mortgageRisk ? (
        <RateRiseNote risk={mortgageRisk} />
      ) : (
        <p className="mt-3 text-sm text-muted">
          No Mortgage, so there is no Outstanding balance, Loan-to-value or Rate headroom to show.
        </p>
      )}
    </DimensionSection>
  );
}
