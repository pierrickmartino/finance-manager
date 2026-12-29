import { type ReactElement, useEffect, useRef } from 'react';
import { Icon } from '@/components/app-shell/icon';
import {
  DATA_CELL_CLASS,
  DATA_NUMBER_CLASS,
  DATA_PHONE_LINE_CLASS,
  DATA_WIDE_CLASS,
} from '@/components/data-table';
import { useFormatter } from '@/components/formatter-provider';
import { BADGE_CLASS } from '@/components/surface';
import type { FinancialIndicator } from '@/lib/financial-health/indicator';
import { CONFIDENCE_WORDS, referenceWords } from '@/lib/financial-health/words';
import { Figure } from './figure';
import { AssessmentBadge } from './financial-insights';
import { IndicatorChangeFigure, IndicatorFigure } from './indicator-figures';
import { RowReading, type RowReadingProps } from './register-pane';

/** How many columns the register has: a row opened in place spans them all. */
export const REGISTER_COLUMNS = 4;

/** A row is one line of text, not a record's two: tighter than the app's other tables. */
const TIGHT_CLASS = 'py-1.5!';
const NUMBER_CLASS = `${DATA_NUMBER_CLASS} ${TIGHT_CLASS}`;

/** Marks a row's button, which the arrow keys walk. */
export const ROW_BUTTON_ATTRIBUTE = 'data-register-row';

interface RegisterRowProps extends RowReadingProps {
  isOpen: boolean;
  /** Opened under itself, where there is no pane beside the register. */
  isInPlace: boolean;
  /** What it opens: the pane, or the row under it. */
  readingId: string;
  onOpen: () => void;
}

/** The days an indicator reads; the Period's, which the page's header names, only when read out. */
function RowReference({ indicator }: { indicator: FinancialIndicator }) {
  const fmt = useFormatter();
  const { name } = referenceWords(indicator.reference, fmt);
  const isPeriod = indicator.reference.kind === 'period';
  return <span className={isPeriod ? 'sr-only' : 'text-xs text-muted'}>{name}</span>;
}

function RowButton({
  row: { id, indicator, told },
  isOpen,
  isInPlace,
  readingId,
  onOpen,
}: RegisterRowProps) {
  const ref = useRef<HTMLButtonElement>(null);
  // Closing the row above moves this one up, maybe out of view.
  useEffect(() => {
    if (isOpen && isInPlace) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, isInPlace]);

  const isPartial = (indicator ?? told[0]?.insight)?.confidence.level === 'partial';
  return (
    <button
      ref={ref}
      type="button"
      {...{ [ROW_BUTTON_ATTRIBUTE]: id }}
      aria-expanded={isOpen}
      aria-controls={isOpen ? readingId : undefined}
      onClick={onOpen}
      className="touch-target flex w-full scroll-mt-32 scroll-mb-4 items-start gap-2 rounded-md text-left"
    >
      {isInPlace && (
        <Icon
          name="expand"
          className={`mt-0.5 size-4 shrink-0 text-muted transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-90' : ''}`}
        />
      )}
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium">{indicator?.label ?? told[0]?.insight.title}</span>
        {isPartial && <span className={BADGE_CLASS.warning}>{CONFIDENCE_WORDS.partial}</span>}
        {indicator && <RowReference indicator={indicator} />}
        {told[0] && <AssessmentBadge assessment={told[0].insight.assessment} />}
      </span>
    </button>
  );
}

/** The indicator's earlier value, its value and its change; a growth's earlier value is a flow. */
function RowFigures({ indicator }: { indicator: FinancialIndicator }) {
  const fmt = useFormatter();
  const { earlier, value } = indicator;
  const isComparable = earlier !== null && earlier.unit === value?.unit;
  return (
    <>
      <td className={`${NUMBER_CLASS} ${DATA_WIDE_CLASS} text-muted`}>
        {isComparable && <Figure value={earlier} fmt={fmt} />}
      </td>
      <td className={`${NUMBER_CLASS} font-medium`}>
        <IndicatorFigure indicator={indicator} fmt={fmt} />
      </td>
      <td className={`${NUMBER_CLASS} ${DATA_WIDE_CLASS}`}>
        <IndicatorChangeFigure indicator={indicator} fmt={fmt} />
      </td>
    </>
  );
}

/**
 * One row of the register: a Financial indicator, or a Financial insight that rests on none. Its
 * name opens it, in the pane beside the register or, without the room for one, under itself.
 */
export function RegisterTableRow(props: RegisterRowProps): ReactElement {
  const fmt = useFormatter();
  const { row, dimension, indicators, isOpen, isInPlace, readingId } = props;
  const { indicator } = row;
  return (
    <>
      <tr className={isOpen ? 'bg-accent-tint' : 'hover:bg-sunken'}>
        <th
          scope="row"
          colSpan={indicator ? undefined : REGISTER_COLUMNS}
          className={`${DATA_CELL_CLASS} ${TIGHT_CLASS} w-full font-normal`}
        >
          <RowButton {...props} />
          {indicator && (
            <div className={`${DATA_PHONE_LINE_CLASS} pl-6`}>
              <IndicatorChangeFigure indicator={indicator} fmt={fmt} />
            </div>
          )}
        </th>
        {indicator && <RowFigures indicator={indicator} />}
      </tr>
      {isOpen && isInPlace && (
        <tr id={readingId}>
          <td colSpan={REGISTER_COLUMNS} className="px-3 pt-3 pb-6">
            <RowReading row={row} dimension={dimension} indicators={indicators} />
          </td>
        </tr>
      )}
    </>
  );
}
