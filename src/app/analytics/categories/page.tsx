import type { Metadata } from 'next';
import {
  categoriesPerIntervalHref,
  CATEGORIES_PER_INTERVAL_PATH,
  NO_PINS,
  periodFromParams,
  unknownPeriod,
  periodDates,
} from '@/lib/analytics/period';
import { periodTransactions } from '@/lib/analytics/section-transactions';
import { getServiceContext } from '@/server/app-context';
import { CATEGORIES_PER_INTERVAL, loadCategoriesPerInterval } from '@/server/services/analytics';
import { PeriodControl } from '../period-control';
import { PeriodPendingProvider, PeriodPendingRegion } from '../period-pending';
import { StreamedSection } from '../section';
import { CategoriesTable } from './categories-table';

export const metadata: Metadata = { title: 'Categories per interval · Finance Manager' };

/**
 * Categories per interval (GLOSSARY), once a Card of Analytics: a page of its own read over the
 * Period preset in the URL's `period` (Last 12 months when missing or unknown), with no Card
 * Period. Every Category group with something booked, its Categories under it, per Interval, in
 * Total and on average over the complete Intervals; each figure opens its Drill-down, which leads
 * back here with the Period. The shell and its header (the title beside the Period control) render at once; the table streams
 * in behind its placeholder and error boundary (../section).
 */
export default async function CategoriesPerIntervalPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string | string[] }>;
}) {
  const params = await searchParams;
  const period = periodFromParams(params);
  const ctx = await getServiceContext();
  const { reading, today, table } = await loadCategoriesPerInterval(ctx, period);

  return (
    <PeriodPendingProvider>
      <section className="flex flex-col gap-5">
        <PeriodControl
          key={categoriesPerIntervalHref(period)}
          title={CATEGORIES_PER_INTERVAL}
          preset={period.preset}
          dates={periodDates(reading)}
          today={today}
          cardPeriods={NO_PINS}
          action={CATEGORIES_PER_INTERVAL_PATH}
          unknownPeriod={unknownPeriod(params)}
        />
        <PeriodPendingRegion>
          <StreamedSection
            name={CATEGORIES_PER_INTERVAL}
            transactions={periodTransactions(reading)}
            frame="card"
          >
            <CategoriesTable table={table} period={period} />
          </StreamedSection>
        </PeriodPendingRegion>
      </section>
    </PeriodPendingProvider>
  );
}
