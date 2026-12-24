import type { Metadata } from 'next';
import {
  categoriesPerIntervalHref,
  CATEGORIES_PER_INTERVAL_PATH,
  intervalFromParams,
  INTERVAL_GRAINS,
  type IntervalGrain,
  NO_PINS,
  periodFromParams,
  unknownPeriod,
  periodDates,
} from '@/lib/analytics/period';
import { periodTransactions } from '@/lib/analytics/section-transactions';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { CATEGORIES_PER_INTERVAL, loadCategoriesPerInterval } from '@/server/services/analytics';
import { PeriodControl } from '../period-control';
import { PeriodPendingProvider, PeriodPendingRegion } from '../period-pending';
import { StreamedSection } from '../section';
import { CategoriesTable } from './categories-table';
import { IntervalSegments } from './interval-segments';
import { TablePlaceholder } from './table-placeholder';

/** The Interval a reading is split by, as the toggle offers it: a day's grain never comes here. */
const gridGrain = (grain: string): IntervalGrain =>
  INTERVAL_GRAINS.find((value) => value === grain) ?? 'month';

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
  searchParams: Promise<{ period?: string | string[]; interval?: string | string[] }>;
}) {
  const params = await searchParams;
  const period = periodFromParams(params);
  const interval = intervalFromParams(params);
  const [ctx, fmt] = await Promise.all([getServiceContext(), getFormatter()]);
  const { reading, today, presetDates, offeredIntervals, table } = await loadCategoriesPerInterval(
    ctx,
    period,
    interval,
    fmt.date,
  );
  // Kept as the Period changes; the Period itself comes from the control's own links.
  const keptParams: Record<string, string> = interval ? { interval } : {};

  return (
    <PeriodPendingProvider>
      <section className="flex flex-col gap-6">
        <PeriodControl
          key={categoriesPerIntervalHref(period, interval)}
          title={CATEGORIES_PER_INTERVAL}
          preset={period.preset}
          dates={periodDates(reading, fmt.date)}
          presetDates={presetDates}
          today={today}
          cardPeriods={NO_PINS}
          action={CATEGORIES_PER_INTERVAL_PATH}
          unknownPeriod={unknownPeriod(params)}
          keptParams={keptParams}
        />
        <PeriodPendingRegion>
          <StreamedSection
            name={CATEGORIES_PER_INTERVAL}
            transactions={periodTransactions(reading)}
            frame="card"
            placeholder={<TablePlaceholder />}
          >
            <CategoriesTable
              table={table}
              period={period}
              // Only when there is a choice: the table keeps no empty row for it.
              controls={
                offeredIntervals.length > 1 ? (
                  <IntervalSegments
                    period={period}
                    grain={gridGrain(reading.grain)}
                    offered={offeredIntervals}
                  />
                ) : undefined
              }
            />
          </StreamedSection>
        </PeriodPendingRegion>
      </section>
    </PeriodPendingProvider>
  );
}
