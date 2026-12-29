import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { PeriodControl } from '@/app/analytics/period-control';
import { PeriodPendingProvider, PeriodPendingRegion } from '@/app/analytics/period-pending';
import { StreamedSection } from '@/app/analytics/section';
import { NO_PINS, periodDates, periodFromParams, unknownPeriod } from '@/lib/analytics/period';
import { periodTransactions } from '@/lib/analytics/section-transactions';
import {
  FINANCIAL_HEALTH,
  FINANCIAL_HEALTH_PATH,
  financialHealthHref,
} from '@/lib/financial-health/links';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { loadFinancialHealth } from '@/server/services/financial-health';
import { HealthPlaceholder } from './health-placeholder';
import { HealthSections } from './health-sections';
import { PrototypeSwitcher } from './prototype/switcher';
import { variantFrom } from './prototype/variants';

export const metadata: Metadata = { title: `${FINANCIAL_HEALTH} · Finance Manager` };

/**
 * Financial health (GLOSSARY, ADR-0062): what the figures of Analytics mean, read over the Period
 * preset in the URL's `period` (Last 12 months when missing or unknown), with no Card Period. The
 * header renders at once; the key indicators and the dimensions stream in behind their placeholder
 * and error boundary. Every figure comes from its service, `loadFinancialHealth`.
 */
export default async function FinancialHealthPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string | string[]; variant?: string | string[] }>;
}): Promise<ReactElement> {
  const params = await searchParams;
  const period = periodFromParams(params);
  const variant = variantFrom(params.variant);
  const [ctx, fmt] = await Promise.all([getServiceContext(), getFormatter()]);
  const { reading, today, presetDates, health } = await loadFinancialHealth(ctx, period, fmt.date);

  return (
    <PeriodPendingProvider>
      <section className="flex flex-col gap-6">
        <PeriodControl
          key={financialHealthHref(period)}
          title={FINANCIAL_HEALTH}
          preset={period.preset}
          dates={periodDates(reading, fmt.date)}
          presetDates={presetDates}
          today={today}
          cardPeriods={NO_PINS}
          action={FINANCIAL_HEALTH_PATH}
          unknownPeriod={unknownPeriod(params)}
        />
        <PeriodPendingRegion>
          {health === null ? (
            <p className="text-sm text-muted">
              No Transactions yet. Import a bank file into an Account to read Financial health.
            </p>
          ) : (
            <StreamedSection
              name={FINANCIAL_HEALTH}
              transactions={periodTransactions(reading)}
              frame="ledger"
              placeholder={<HealthPlaceholder />}
            >
              <HealthSections health={health} fmt={fmt} variant={variant} />
            </StreamedSection>
          )}
        </PeriodPendingRegion>
        <PrototypeSwitcher current={variant} />
      </section>
    </PeriodPendingProvider>
  );
}
