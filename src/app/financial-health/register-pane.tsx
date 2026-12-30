import type { ReactElement } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { CARD_CLASS, HEADLINE_AMOUNT_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import type { FinancialIndicator, HealthDimension } from '@/lib/financial-health/indicator';
import type { RegisterRow } from '@/lib/financial-health/register';
import { DimensionDrawing } from './dimension-drawing';
import { InsightList } from './financial-insights';
import { IndicatorDetails } from './indicator-details';
import { IndicatorChangeLine, IndicatorFigure } from './indicator-figures';

export interface RowReadingProps {
  row: RegisterRow;
  dimension: HealthDimension;
  /** Every indicator of the page: an insight can rest on another dimension's. */
  indicators: readonly FinancialIndicator[];
}

/** What a row says once open: its Financial insights, its working, its dimension's drawings. */
export function RowReading({ row, dimension, indicators }: RowReadingProps): ReactElement {
  return (
    // The drawings lay themselves out by the room they have here, not by the screen's.
    <div className="@container flex min-w-0 flex-col gap-6">
      {row.told.length > 0 && (
        <InsightList told={row.told} beside={row.indicator} indicators={indicators} />
      )}
      {row.indicator && <IndicatorDetails indicator={row.indicator} />}
      <DimensionDrawing dimension={dimension} />
    </div>
  );
}

/** The value and the change of the pane's indicator, over what it says. */
function PaneHeadline({ indicator }: { indicator: FinancialIndicator }): ReactElement {
  const fmt = useFormatter();
  return (
    <div className="mb-4 flex flex-col gap-1">
      <h2 className={SECTION_TITLE_CLASS}>{indicator.label}</h2>
      <p className={HEADLINE_AMOUNT_CLASS}>
        <IndicatorFigure indicator={indicator} fmt={fmt} />
      </p>
      <p className="text-sm">
        <IndicatorChangeLine indicator={indicator} fmt={fmt} />
      </p>
    </div>
  );
}

/**
 * The open row beside the register, from `lg`: it stays in view under the sticky page header and
 * scrolls on its own. Key it by row, so each one opens at its top.
 */
export function RegisterPane({ id, ...reading }: RowReadingProps & { id: string }): ReactElement {
  const { indicator, told } = reading.row;
  return (
    <section
      id={id}
      aria-label={indicator?.label ?? told[0]?.insight.title}
      className={`sticky top-[calc(var(--bar-height)+4rem)] max-h-[calc(100dvh-var(--bar-height)-5rem)] overflow-y-auto p-4 max-lg:hidden ${CARD_CLASS}`}
    >
      {indicator ? <PaneHeadline indicator={indicator} /> : <h2 className="sr-only">Selected</h2>}
      <RowReading {...reading} />
    </section>
  );
}
