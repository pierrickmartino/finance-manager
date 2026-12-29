import type { ComponentType, ReactElement } from 'react';
import type { DimensionId, FinancialHealth } from '@/lib/financial-health/indicator';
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

/** Each dimension's own section (./dimensions), with its charts. */
const SECTIONS: Record<DimensionId, ComponentType<DimensionProps>> = {
  profitability: ProfitabilitySection,
  liquidity: LiquiditySection,
  incomeStability: IncomeStabilitySection,
  spendingStructure: SpendingStructureSection,
  debt: DebtSection,
  wealth: WealthSection,
};

interface HealthSectionsProps {
  health: Promise<FinancialHealth>;
  fmt: Formatter;
}

/** Financial health once worked out: the key indicators, what its rules find, then its dimensions. */
export async function HealthSections({ health, fmt }: HealthSectionsProps): Promise<ReactElement> {
  const loaded = await health;
  return (
    <div className="flex min-w-0 flex-col gap-10">
      <KeyIndicators health={loaded} fmt={fmt} />
      <FinancialInsights health={loaded} fmt={fmt} />
      {loaded.dimensions.map((dimension) => {
        const Section = SECTIONS[dimension.id];
        return (
          <Section
            key={dimension.id}
            dimension={dimension}
            insights={<DimensionInsights health={loaded} dimension={dimension.id} fmt={fmt} />}
          />
        );
      })}
      <p className="text-xs text-muted">
        Financial health says what the figures of Analytics mean. It gives no advice and no overall
        score.
      </p>
    </div>
  );
}
