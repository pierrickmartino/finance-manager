import type { ReactElement } from 'react';
import { PageHeader } from '@/components/page-header';
import { PLACEHOLDER_CLASS } from '@/components/surface';
import { FINANCIAL_HEALTH } from '@/lib/financial-health/links';
import { HealthPlaceholder } from './health-placeholder';

/**
 * Shown the moment Financial health opens, until its shell renders: its header, quiet blocks for
 * the Period's dates and control, then the placeholder the shell keeps while the figures stream in.
 */
export default function Loading(): ReactElement {
  return (
    <section
      aria-label={`Loading ${FINANCIAL_HEALTH}`}
      aria-busy="true"
      className="flex flex-col gap-6"
    >
      <PageHeader
        isLoading
        title={FINANCIAL_HEALTH}
        context={<div className={`${PLACEHOLDER_CLASS} h-3 w-36`} />}
        period={<div className={`${PLACEHOLDER_CLASS} h-8 w-72 max-w-full`} />}
      />
      <HealthPlaceholder />
    </section>
  );
}
