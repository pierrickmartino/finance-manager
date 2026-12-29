import type { ReactElement } from 'react';
import type { FinancialHealth } from '@/lib/financial-health/indicator';
import type { Formatter } from '@/lib/format';
import { Register } from './register';
import { RulesNote } from './rules-note';

interface HealthSectionsProps {
  health: Promise<FinancialHealth>;
  fmt: Formatter;
}

/** Financial health once worked out: its register, then what its rules could not check. */
export async function HealthSections({ health, fmt }: HealthSectionsProps): Promise<ReactElement> {
  const loaded = await health;
  return (
    <Register health={loaded}>
      <RulesNote health={loaded} fmt={fmt} />
    </Register>
  );
}
