import type { ReactElement } from 'react';
import type { ProfitabilityDimension } from '@/lib/financial-health/indicator';
import { DimensionSection, type DimensionProps } from '../dimension-section';
import { MonthlyChart } from '../monthly-chart';

/** Financial health's Profitability: its indicators, then Profit in each month of the Period. */
export function ProfitabilitySection({
  dimension,
  insights,
}: DimensionProps<ProfitabilityDimension>): ReactElement {
  const { monthlyProfit } = dimension;
  return (
    <DimensionSection dimension={dimension} insights={insights}>
      <div className="mt-6">
        <MonthlyChart
          title="Profit per month"
          months={monthlyProfit}
          words={{ above: 'Profit', below: 'Loss' }}
        />
      </div>
    </DimensionSection>
  );
}
