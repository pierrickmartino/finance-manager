'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import {
  CARD_CLASS,
  FIGURE_LABEL_CLASS,
  SECTION_TITLE_CLASS,
  STATEMENT_HEADLINE_CLASS,
} from '@/components/surface';
import { TotalAmount } from '@/components/total-amount';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { formatBasisPoints } from '@/lib/mortgages/basis-points';
import {
  simulateRate,
  startingRate,
  type RateStress as RateStressData,
  type RateStressBasis,
} from '@/lib/mortgages/rate-stress';
import { wholeChf } from '@/lib/real-estate/format';
import { RateSlider } from './rate-slider';
import { exposureSentences, withheldSentence } from './sentences';

/**
 * The Rate stress test (GLOSSARY), under the Mortgages page's cross-section: what a year would
 * cost if every Mortgage were at the rate on the slider. The rate is held here only, never saved,
 * as every what-if (ADR-0050). Nothing shows while nothing is owed.
 */
export function RateStress({ stress }: { stress: RateStressData }) {
  const title = useRef<HTMLHeadingElement>(null);
  // Opened by its own link (Financial health): Next scrolls while the page's skeleton shows, before
  // there is a test to scroll to.
  useEffect(() => {
    if (window.location.hash === `#${title.current?.id}`) title.current?.scrollIntoView();
  }, []);
  if (stress.kind === 'noDebt') return null;
  return (
    <section aria-labelledby="rate-stress" className="flex flex-col gap-3">
      <h2 ref={title} id="rate-stress" className={`${SECTION_TITLE_CLASS} scroll-mt-4`}>
        Rate stress test
      </h2>
      {stress.kind === 'noFxRate' ? (
        <p className="text-sm text-muted">
          No FX rate yet to convert every loan to CHF, so there is no total debt to try a rate on.
        </p>
      ) : (
        <StressCard basis={stress} />
      )}
    </section>
  );
}

function StressCard({ basis }: { basis: RateStressBasis }) {
  const fmt = useFormatter();
  const { year } = basis;
  const [rate, setRate] = useState(() => startingRate(year));
  const simulated = simulateRate(basis, rate);
  const { additionalCostMinor, profitMinor } = simulated;
  const rateText = formatBasisPoints(rate, fmt.settings.numberFormat);
  return (
    <div className={`${CARD_CLASS} grid gap-x-12 gap-y-6 p-4 lg:grid-cols-2`}>
      <div className="flex min-w-0 flex-col gap-6">
        <Figure id="stress-debt" label="Outstanding balance today">
          <TotalAmount minor={basis.owedMinor} fmt={fmt} />
        </Figure>
        <RateSlider rate={rate} onChange={setRate} />
        <ul className="flex flex-col gap-1 text-sm text-ink-soft">
          {exposureSentences(basis, fmt).map((sentence) => (
            <li key={sentence}>{sentence}</li>
          ))}
        </ul>
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <div className="grid grid-cols-2 gap-x-4 gap-y-6">
          <Figure id="stress-yearly" label="Yearly interest">
            <TotalAmount minor={simulated.yearlyInterestMinor} fmt={fmt} />
          </Figure>
          <Figure id="stress-monthly" label="Monthly interest">
            <TotalAmount minor={simulated.monthlyInterestMinor} fmt={fmt} />
          </Figure>
          <Figure id="stress-additional" label="Additional yearly cost">
            <AdditionalCost minor={additionalCostMinor} fmt={fmt} />
          </Figure>
          <Figure
            id="stress-profit"
            label="Estimated Profit"
            note={`${wholeChf(year.profitMinor, fmt)} over the last 12 months`}
          >
            <span className={profitMinor !== null && profitMinor < 0 ? 'text-negative' : ''}>
              <TotalAmount minor={profitMinor} fmt={fmt} />
            </span>
          </Figure>
        </div>
        <p role="status" className="sr-only">
          {`At ${rateText}, ${wholeChf(simulated.yearlyInterestMinor, fmt)} of interest a year`}
          {profitMinor !== null && `, an estimated Profit of ${wholeChf(profitMinor, fmt)}`}
        </p>
        <Assumptions basis={basis} fmt={fmt} />
      </div>
    </div>
  );
}

interface FigureProps {
  id: string;
  label: string;
  note?: string;
  children: ReactNode;
}

function Figure({ id, label, note, children }: FigureProps) {
  return (
    <div role="group" aria-labelledby={id} className="flex min-w-0 flex-col gap-1">
      <span id={id} className={FIGURE_LABEL_CLASS}>
        {label}
      </span>
      <span className={STATEMENT_HEADLINE_CLASS}>{children}</span>
      {note && <span className="text-xs text-muted">{note}</span>}
    </div>
  );
}

/** A change in a cost: paying more is the bad direction. */
function AdditionalCost({ minor, fmt }: { minor: number | null; fmt: Formatter }) {
  if (minor === null) return <TotalAmount minor={null} fmt={fmt} />;
  const tone = minor > 0 ? 'text-negative' : minor < 0 ? 'text-positive' : '';
  return (
    <span className={tone} title={fmt.amount(minor, { currency: BASE_CURRENCY, hasPlus: true })}>
      {fmt.amount(minor, { currency: BASE_CURRENCY, isWhole: true, hasPlus: true })}
    </span>
  );
}

/** What the estimate takes as unchanged, or why there is none. */
function Assumptions({ basis: { year }, fmt }: { basis: RateStressBasis; fmt: Formatter }) {
  return (
    <div className="flex flex-col gap-1 border-t border-rule pt-4 text-xs text-muted">
      {year.withheld !== null || year.interestMinor === null ? (
        <p>{withheldSentence(year.withheld ?? { kind: 'noFxRate' })}</p>
      ) : (
        <p>
          Assumes unchanged income and other expenses over the last 12 months, with the{' '}
          {wholeChf(year.interestMinor, fmt)} of Mortgage interest booked replaced by the simulated
          interest on today’s debt. Principal repayments are not in Profit. Tax effects are left
          out.
        </p>
      )}
      {year.unclassifiedMinor !== 0 && (
        <p>
          {wholeChf(year.unclassifiedMinor, fmt)} net is still Unclassified, so it is not in Profit.
        </p>
      )}
      <p>Nothing here is saved.</p>
    </div>
  );
}
