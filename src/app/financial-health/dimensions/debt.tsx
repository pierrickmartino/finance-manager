import type { ReactElement } from 'react';
import { DimensionSection, type DimensionProps } from '../dimension-section';

/** Financial health's Debt and financing. */
export function DebtSection({ dimension }: DimensionProps): ReactElement {
  return <DimensionSection dimension={dimension} />;
}
