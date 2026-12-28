import type { ReactElement } from 'react';
import { DimensionSection, type DimensionProps } from '../dimension-section';

/** Financial health's Spending structure. */
export function SpendingStructureSection({ dimension }: DimensionProps): ReactElement {
  return <DimensionSection dimension={dimension} />;
}
