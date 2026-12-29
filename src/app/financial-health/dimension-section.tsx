import type { ReactElement, ReactNode } from 'react';
import { SectionCard } from '@/app/analytics/section';
import {
  DATA_HEAD_CLASS,
  DATA_NUMBER_HEAD_CLASS,
  DATA_WIDE_CLASS,
  DataTable,
} from '@/components/data-table';
import type { HealthDimension } from '@/lib/financial-health/indicator';
import { IndicatorRow } from './indicator-row';

export interface DimensionProps<Dimension extends HealthDimension> {
  dimension: Dimension;
  /** Its Financial insights that do not stand above the dimensions, when it has any. */
  insights?: ReactNode;
}

interface DimensionSectionProps extends DimensionProps<HealthDimension> {
  /** What stands under the table: the dimension's charts and notes. */
  children?: ReactNode;
}

/**
 * One dimension of Financial health at full width: a table of its indicators, whose rows open in
 * place, its Financial insights that do not lead the page, then what its own section adds. Nothing at all while it has no indicator.
 */
export function DimensionSection({
  dimension,
  insights,
  children,
}: DimensionSectionProps): ReactElement | null {
  const { label, indicators } = dimension;
  if (indicators.length === 0) return null;
  return (
    <SectionCard name={label} frame="ledger">
      <DataTable
        label={`${label} indicators`}
        empty="No Financial indicator."
        head={
          <>
            <th className={DATA_HEAD_CLASS}>Financial indicator</th>
            <th className={DATA_NUMBER_HEAD_CLASS}>Value</th>
            <th className={`${DATA_NUMBER_HEAD_CLASS} ${DATA_WIDE_CLASS}`}>Change</th>
          </>
        }
      >
        {indicators.map((indicator) => (
          <IndicatorRow key={indicator.id} indicator={indicator} />
        ))}
      </DataTable>
      {insights}
      {children}
    </SectionCard>
  );
}
