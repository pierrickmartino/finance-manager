import Link from 'next/link';
import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { toneOf } from '@/app/analytics/key-figure-change';
import { BADGE_CLASS, ROW_LINK_CLASS } from '@/components/surface';
import {
  doubtsOfChange,
  type FinancialIndicator,
  type IndicatorChange,
} from '@/lib/financial-health/indicator';
import { CONFIDENCE_WORDS } from '@/lib/financial-health/words';
import type { Formatter } from '@/lib/format';
import { directionOf } from '@/lib/reporting/change-direction';
import { ChangeFigure, Figure } from './figure';

interface IndicatorFigureProps {
  indicator: FinancialIndicator;
  fmt: Formatter;
}

/** An indicator's value, opening its data; "Unavailable" in words, never a zero or a blank. */
export function IndicatorFigure({ indicator, fmt }: IndicatorFigureProps): ReactElement {
  if (indicator.value === null) return <span className="text-muted">Unavailable</span>;
  return (
    <FigureLink href={indicator.href}>
      <Figure value={indicator.value} fmt={fmt} />
    </FigureLink>
  );
}

/**
 * An indicator's change alone, for a table's cell, with a doubt over the Comparison period that the
 * value does not share beside it. Nothing when it is not compared: the open row says why.
 */
export function IndicatorChangeFigure({
  indicator,
  fmt,
}: IndicatorFigureProps): ReactElement | null {
  if (!indicator.change) return null;
  return (
    <>
      <ChangeLink change={indicator.change} fmt={fmt} />
      <PartialChange indicator={indicator} />
    </>
  );
}

/** An indicator's change with what it is compared with, or why there is none. */
export function IndicatorChangeLine({ indicator, fmt }: IndicatorFigureProps): ReactElement | null {
  const { change, comparisonNote, confidence, value } = indicator;
  if (change) {
    return (
      <>
        <ChangeLink change={change} fmt={fmt} hasLabel />
        <PartialChange indicator={indicator} />
      </>
    );
  }
  const note = value === null ? confidence.reasons[0]?.text : comparisonNote;
  return note ? <span className="text-muted">{note}</span> : null;
}

function PartialChange({ indicator }: Pick<IndicatorFigureProps, 'indicator'>) {
  if (!doubtsOfChange(indicator)) return null;
  return (
    <>
      {' '}
      <span className={`${BADGE_CLASS.warning} inline-block whitespace-nowrap`}>
        {CONFIDENCE_WORDS.partial} change
      </span>
    </>
  );
}

interface ChangeLinkProps {
  change: IndicatorChange;
  fmt: Formatter;
  /** Says what it is compared with. */
  hasLabel?: boolean;
}

function ChangeLink({ change, fmt, hasLabel = false }: ChangeLinkProps) {
  const { arrow, word } = directionOf(change.amount);
  const line = (
    <>
      <span className={toneOf(change.isGood)}>
        <span aria-hidden className="mr-0.5">
          {arrow}
        </span>
        <span className="sr-only">{word} </span>
        <ChangeFigure change={change} fmt={fmt} />
      </span>
      {hasLabel && <span className="text-muted"> {change.label}</span>}
    </>
  );
  if (!change.href) return <span>{line}</span>;
  return (
    <Link href={change.href} className={ROW_LINK_CLASS}>
      {line}
    </Link>
  );
}
