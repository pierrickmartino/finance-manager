import type { ReactElement } from 'react';
import { PLACEHOLDER_CLASS } from '@/components/surface';
import { FINANCIAL_HEALTH } from '@/lib/financial-health/links';

/** Financial health's figures while they are worked out: the key indicators, then a table. */
export function HealthPlaceholder(): ReactElement {
  return (
    <section
      aria-label={FINANCIAL_HEALTH}
      aria-busy="true"
      className="flex min-w-0 flex-col gap-10"
    >
      <span className="sr-only">Loading</span>
      <div className="border-y border-rule py-4">
        <div className={`${PLACEHOLDER_CLASS} h-20 w-full`} />
      </div>
      <div className={`${PLACEHOLDER_CLASS} h-64 w-full`} />
    </section>
  );
}
