import Link from 'next/link';
import type { ReactElement } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { GoLink } from '@/components/links';
import { TEXT_LINK_CLASS } from '@/components/surface';
import type { MortgageRisk } from '@/lib/financial-health/debt';
import type {
  HealthDimension,
  IncomeStabilityDimension,
  WealthDimension,
} from '@/lib/financial-health/indicator';
import { CategoryChangesChart } from './dimensions/category-changes';
import { GrossAssetsStrip } from './dimensions/gross-assets-strip';
import { NetWorthBridgeChart } from './dimensions/net-worth-bridge';
import { OtherBalanceCausesList } from './dimensions/other-balance-causes';
import { Figure } from './figure';
import { MonthlyChart } from './monthly-chart';

/** Income in each month; what it is made of is Analytics' to draw, so it links there. */
function IncomeDrawing({ dimension }: { dimension: IncomeStabilityDimension }): ReactElement {
  return (
    <div>
      <MonthlyChart
        title="Income per month"
        months={dimension.monthlyIncome}
        words={{ above: 'Income', below: 'Negative Income' }}
      />
      <p className="mt-3 text-sm text-muted">
        What Income is made of, with the money in still Unclassified:{' '}
        <Link href={dimension.incomeByCategoryHref} className={`touch-target ${TEXT_LINK_CLASS}`}>
          Income by Category on Analytics
        </Link>
      </p>
    </div>
  );
}

/** What a rise in rates assumes, how much of the debt it would reach now, and where to try one. */
function RateRiseNote({ risk: { saron, rateStressHref } }: { risk: MortgageRisk }): ReactElement {
  const fmt = useFormatter();
  const inSaron =
    saron &&
    (saron.amount > 0 ? (
      <>
        <Figure value={{ unit: 'chf', amount: saron.amount }} fmt={fmt} /> of it (
        {fmt.percent(saron.share)}) is in SARON Tranches today.
      </>
    ) : (
      'None of it is in SARON Tranches today.'
    ));
  return (
    <div className="flex flex-col items-start gap-2 text-sm text-muted">
      <p>
        Interest sensitivity and Rate headroom both assume the whole Outstanding balance is repriced
        at once. {inSaron} Neither is an affordability check.
      </p>
      <GoLink href={rateStressHref}>Try a rate in the Rate stress test</GoLink>
    </div>
  );
}

/** What moved Net worth, where gross assets sit, then what is behind Other balance changes. */
function WealthDrawing({
  dimension: { netWorthBridge, grossAssets, otherBalanceCauses },
}: {
  dimension: WealthDimension;
}): ReactElement {
  return (
    <div className="flex flex-col gap-6">
      {netWorthBridge && <NetWorthBridgeChart bridge={netWorthBridge} />}
      {grossAssets && <GrossAssetsStrip assets={grossAssets} />}
      {otherBalanceCauses && <OtherBalanceCausesList traced={otherBalanceCauses} />}
    </div>
  );
}

/** What a dimension adds to its indicators: its drawings, or a note. Liquidity adds nothing. */
export function DimensionDrawing({
  dimension,
}: {
  dimension: HealthDimension;
}): ReactElement | null {
  switch (dimension.id) {
    case 'profitability':
      return (
        <MonthlyChart
          title="Profit per month"
          months={dimension.monthlyProfit}
          words={{ above: 'Profit', below: 'Loss' }}
        />
      );
    case 'liquidity':
      return null;
    case 'incomeStability':
      return <IncomeDrawing dimension={dimension} />;
    case 'spendingStructure':
      return <CategoryChangesChart changes={dimension.categoryChanges} />;
    case 'debt':
      return dimension.mortgageRisk ? (
        <RateRiseNote risk={dimension.mortgageRisk} />
      ) : (
        <p className="text-sm text-muted">
          No Mortgage, so there is no Outstanding balance, Loan-to-value or Rate headroom to show.
        </p>
      );
    case 'wealth':
      return <WealthDrawing dimension={dimension} />;
  }
}
