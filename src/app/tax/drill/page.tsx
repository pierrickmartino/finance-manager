import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackLink } from '@/components/links';
import { PageHeader } from '@/components/page-header';
import { WARNING_NOTICE_CLASS } from '@/components/surface';
import { periodDates } from '@/lib/analytics/period';
import { BASE_CURRENCY } from '@/lib/currency';
import type { PageParams } from '@/lib/list-location';
import { leftOutForFx, plural } from '@/lib/reporting/drill-summary';
import { taxDrillOf, taxHref } from '@/lib/tax/links';
import { taxYearOf } from '@/lib/tax/year';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { readOnce, titled } from '@/server/page-metadata';
import { NotFoundError } from '@/server/services/errors';
import { swissToday } from '@/server/services/fx/dates';
import { listTaxYears, readTaxDrill, type TaxDrill } from '@/server/services/tax';
import { AmountTable } from './amount-table';

const loadDrill = readOnce(async function loadDrill(params: PageParams): Promise<TaxDrill> {
  const ctx = await getServiceContext();
  const target = taxDrillOf(params);
  if (!target) notFound();
  const today = swissToday();
  const year = taxYearOf(params.year, await listTaxYears(ctx, { today }), today);
  try {
    return await readTaxDrill(ctx, { ...target, year, today });
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
});

/** "3a contributions · Pillar 3a": the total, and the Account it is broken down to. */
const drillTitle = ({ name, accountName }: TaxDrill): string =>
  accountName ? `${name} · ${accountName}` : name;

interface TaxDrillPageProps {
  searchParams: Promise<PageParams>;
}

export async function generateMetadata({ searchParams }: TaxDrillPageProps): Promise<Metadata> {
  return titled(drillTitle(await loadDrill(await searchParams)));
}

/**
 * The Drill-down (GLOSSARY) of one total of the Tax file: exactly the Transactions and Split
 * lines it counts in its Tax year, with the way back.
 */
export default async function TaxDrillPage({ searchParams }: TaxDrillPageProps) {
  const params = await searchParams;
  const [drill, fmt] = await Promise.all([loadDrill(params), getFormatter()]);
  const { year, amounts, chfMinor, unconvertedCount } = drill;

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title={drillTitle(drill)}
        back={<BackLink href={taxHref(year)} place="Tax file" />}
        context={
          <p>
            Tax year {year}
            {drill.isToDate && ' to date'}, {periodDates(drill, fmt.date)}
          </p>
        }
      />
      <p role="status" className="text-lg text-ink tabular-nums">
        {plural(amounts.length, 'amount')}, total{' '}
        {fmt.amount(chfMinor, { currency: BASE_CURRENCY })}
      </p>
      {unconvertedCount > 0 && (
        <p role="status" className={WARNING_NOTICE_CLASS}>
          {leftOutForFx(unconvertedCount, 'amount')}
        </p>
      )}
      <AmountTable amounts={amounts} fmt={fmt} />
    </section>
  );
}
