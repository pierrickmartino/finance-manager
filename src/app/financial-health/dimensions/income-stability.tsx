import Link from 'next/link';
import type { ReactElement } from 'react';
import { TEXT_LINK_CLASS } from '@/components/surface';
import type { IncomeStabilityDimension } from '@/lib/financial-health/indicator';
import { DimensionSection, type DimensionProps } from '../dimension-section';
import { MonthlyChart } from '../monthly-chart';

/**
 * Financial health's Income stability: its indicators, then Income in each month of the Period.
 * What Income is made of is Analytics' to draw, so it links there.
 */
export function IncomeStabilitySection({
  dimension,
  insights,
}: DimensionProps<IncomeStabilityDimension>): ReactElement {
  const { monthlyIncome, incomeByCategoryHref } = dimension;
  return (
    <DimensionSection dimension={dimension} insights={insights}>
      <div className="mt-6">
        <MonthlyChart
          title="Income per month"
          months={monthlyIncome}
          words={{ above: 'Income', below: 'Negative Income' }}
        />
      </div>
      <p className="mt-3 text-sm text-muted">
        What Income is made of, with the money in still Unclassified:{' '}
        <Link href={incomeByCategoryHref} className={`touch-target ${TEXT_LINK_CLASS}`}>
          Income by Category on Analytics
        </Link>
      </p>
    </DimensionSection>
  );
}
