import type { ReactElement } from 'react';
import type {
  DimensionId,
  FinancialHealth,
  HealthDimension,
} from '@/lib/financial-health/indicator';
import type { Formatter } from '@/lib/format';
import type { DimensionProps } from './dimension-section';
import { DebtSection } from './dimensions/debt';
import { IncomeStabilitySection } from './dimensions/income-stability';
import { LiquiditySection } from './dimensions/liquidity';
import { ProfitabilitySection } from './dimensions/profitability';
import { SpendingStructureSection } from './dimensions/spending-structure';
import { WealthSection } from './dimensions/wealth';
import { DimensionInsights, FinancialInsights } from './financial-insights';
import { KeyIndicators } from './key-indicators';
import { VariantA } from './prototype/variant-a';
import { VariantB } from './prototype/variant-b';
import { VariantC } from './prototype/variant-c';
import type { VariantKey } from './prototype/variants';

/** A dimension's own section (./dimensions), with its charts. */
function DimensionBody({ dimension, insights }: DimensionProps<HealthDimension>): ReactElement {
  switch (dimension.id) {
    case 'profitability':
      return <ProfitabilitySection dimension={dimension} insights={insights} />;
    case 'liquidity':
      return <LiquiditySection dimension={dimension} insights={insights} />;
    case 'incomeStability':
      return <IncomeStabilitySection dimension={dimension} insights={insights} />;
    case 'spendingStructure':
      return <SpendingStructureSection dimension={dimension} insights={insights} />;
    case 'debt':
      return <DebtSection dimension={dimension} insights={insights} />;
    case 'wealth':
      return <WealthSection dimension={dimension} insights={insights} />;
  }
}

interface HealthSectionsProps {
  health: Promise<FinancialHealth>;
  fmt: Formatter;
  /** PROTOTYPE (./prototype): which drawing of the page. */
  variant?: VariantKey;
}

/** Financial health once worked out: the key indicators, what its rules find, then its dimensions. */
export async function HealthSections({
  health,
  fmt,
  variant = 'today',
}: HealthSectionsProps): Promise<ReactElement> {
  const loaded = await health;
  if (variant === 'A') return <VariantA health={loaded} />;
  if (variant === 'B') {
    const bodies = Object.fromEntries(
      loaded.dimensions.map((one) => [one.id, <DimensionBody key={one.id} dimension={one} />]),
    ) as Record<DimensionId, ReactElement>;
    return <VariantB health={loaded} bodies={bodies} />;
  }
  if (variant === 'C') return <VariantC health={loaded} />;
  return (
    <div className="flex min-w-0 flex-col gap-10">
      <KeyIndicators health={loaded} fmt={fmt} />
      <FinancialInsights health={loaded} fmt={fmt} />
      {loaded.dimensions.map((dimension) => (
        <DimensionBody
          key={dimension.id}
          dimension={dimension}
          insights={<DimensionInsights health={loaded} dimension={dimension.id} fmt={fmt} />}
        />
      ))}
      <p className="text-xs text-muted">
        Financial health says what the figures of Analytics mean. It gives no advice and no overall
        score.
      </p>
    </div>
  );
}
