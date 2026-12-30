import type { ReactElement } from 'react';
import { dataDoubts } from '@/lib/financial-health/data-doubts';
import type { FinancialHealth } from '@/lib/financial-health/indicator';
import type { Formatter } from '@/lib/format';
import { DataDoubts } from './data-doubts';
import { Register } from './register';
import { RulesNote } from './rules-note';

interface HealthSectionsProps {
  health: Promise<FinancialHealth>;
  fmt: Formatter;
}

/** Financial health once worked out: the data in doubt, its register, then what its rules could not check. */
export async function HealthSections({ health, fmt }: HealthSectionsProps): Promise<ReactElement> {
  const loaded = await health;
  return (
    <div className="flex flex-col gap-6">
      <DataDoubts doubts={dataDoubts(loaded)} />
      <Register health={loaded}>
        <RulesNote health={loaded} fmt={fmt} />
      </Register>
    </div>
  );
}
