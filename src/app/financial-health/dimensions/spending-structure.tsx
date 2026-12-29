import type { ReactElement } from 'react';
import type { SpendingStructureDimension } from '@/lib/financial-health/indicator';
import { DimensionSection, type DimensionProps } from '../dimension-section';
import { CategoryChangesChart } from './category-changes';

/** Financial health's Spending structure: its indicators, then the Categories that moved most. */
export function SpendingStructureSection({
  dimension,
  insights,
}: DimensionProps<SpendingStructureDimension>): ReactElement {
  const { categoryChanges } = dimension;
  return (
    <DimensionSection dimension={dimension} insights={insights}>
      <div className="mt-6">
        <CategoryChangesChart changes={categoryChanges} />
      </div>
    </DimensionSection>
  );
}
