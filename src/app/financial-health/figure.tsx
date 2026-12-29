import { Fragment, type ReactElement } from 'react';
import type {
  ConfidenceReason,
  IndicatorChange,
  IndicatorValue,
} from '@/lib/financial-health/indicator';
import type { HealthText } from '@/lib/financial-health/insight';
import { changeWords, inFullWords, valueWords } from '@/lib/financial-health/words';
import type { Formatter } from '@/lib/format';

/**
 * A figure of Financial health as every part of the page writes it: words.ts rounds it, and a total
 * in CHF keeps its cents in its tooltip (docs/design-system.md, Figures).
 */
export function Figure({ value, fmt }: { value: IndicatorValue; fmt: Formatter }): ReactElement {
  return <span title={inFullWords(value, fmt)}>{valueWords(value, fmt)}</span>;
}

/** A change, signed, with its % when that says something. */
export function ChangeFigure({
  change,
  fmt,
}: {
  change: Pick<IndicatorChange, 'unit' | 'amount' | 'percent'>;
  fmt: Formatter;
}): ReactElement {
  return (
    <span title={inFullWords(change, fmt, { hasPlus: true })}>{changeWords(change, fmt)}</span>
  );
}

/** An insight's message or condition, its figures written in place. */
export function FigureText({ text, fmt }: { text: HealthText; fmt: Formatter }): ReactElement {
  return (
    <>
      {text.map((part, index) => (
        // The parts of one text never move: their place is what tells them apart.
        <Fragment key={index}>
          {typeof part === 'string' ? part : <Figure value={part} fmt={fmt} />}
        </Fragment>
      ))}
    </>
  );
}

/** A Data confidence reason, with the figure it ends on, as `reasonWords` writes it. */
export function ReasonText({
  reason: { text, value },
  fmt,
}: {
  reason: ConfidenceReason;
  fmt: Formatter;
}): ReactElement {
  if (!value) return <>{text}</>;
  return (
    <>
      {text}: <Figure value={value} fmt={fmt} />.
    </>
  );
}
