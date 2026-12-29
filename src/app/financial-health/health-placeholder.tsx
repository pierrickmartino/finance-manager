import type { ReactElement } from 'react';
import { PLACEHOLDER_CLASS } from '@/components/surface';
import { FINANCIAL_HEALTH } from '@/lib/financial-health/links';

/** Financial health's figures while they are worked out: the register, and its pane beside it. */
export function HealthPlaceholder(): ReactElement {
  return (
    <section
      aria-label={FINANCIAL_HEALTH}
      aria-busy="true"
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_28rem]"
    >
      <span className="sr-only">Loading</span>
      <div className="flex min-w-0 flex-col gap-3">
        <div className={`${PLACEHOLDER_CLASS} h-8 w-96 max-w-full`} />
        <div className={`${PLACEHOLDER_CLASS} h-160 w-full`} />
      </div>
      <div className={`${PLACEHOLDER_CLASS} h-160 w-full max-lg:hidden`} />
    </section>
  );
}
