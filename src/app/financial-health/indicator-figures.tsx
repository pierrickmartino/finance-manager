import Link from 'next/link';
import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { toneOf } from '@/app/analytics/key-figure-change';
import { ROW_LINK_CLASS } from '@/components/surface';
import type { FinancialIndicator, IndicatorChange } from '@/lib/financial-health/indicator';
import { changeWords, valueWords } from '@/lib/financial-health/words';
import type { Formatter } from '@/lib/format';
import { directionOf } from '@/lib/reporting/change-direction';

interface IndicatorFigureProps {
  indicator: FinancialIndicator;
  fmt: Formatter;
}

/** An indicator's value, opening its data; "Unavailable" in words, never a zero or a blank. */
export function IndicatorFigure({ indicator, fmt }: IndicatorFigureProps): ReactElement {
  if (indicator.value === null) return <span className="text-muted">Unavailable</span>;
  return <FigureLink href={indicator.href}>{valueWords(indicator.value, fmt)}</FigureLink>;
}

/** An indicator's change and what it is compared with, or why there is none. */
export function IndicatorChangeLine({ indicator, fmt }: IndicatorFigureProps): ReactElement | null {
  const { change, comparisonNote, confidence, value } = indicator;
  if (change) return <ChangeFigure change={change} fmt={fmt} />;
  const note = value === null ? confidence.reasons[0]?.text : comparisonNote;
  return note ? <span className="text-muted">{note}</span> : null;
}

function ChangeFigure({ change, fmt }: { change: IndicatorChange; fmt: Formatter }) {
  const { arrow, word } = directionOf(change.amount);
  const words = changeWords(change, fmt);
  const line = (
    <>
      <span className={toneOf(change.isGood)}>
        <span aria-hidden className="mr-0.5">
          {arrow}
        </span>
        <span className="sr-only">{word} </span>
        {words}
      </span>{' '}
      <span className="text-muted">{change.label}</span>
    </>
  );
  if (!change.href) return <span>{line}</span>;
  return (
    <Link href={change.href} className={ROW_LINK_CLASS}>
      {line}
    </Link>
  );
}
