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
import { NotFoundError } from '@/server/services/errors';
import { swissToday } from '@/server/services/fx/dates';
import { listTaxYears, readTaxDrill, type TaxDrill } from '@/server/services/tax';
import { AmountTable } from './amount-table';

export const metadata: Metadata = { title: 'Drill-down · Finance Manager' };

async function loadDrill(params: PageParams): Promise<TaxDrill> {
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
}

/**
 * The Drill-down (GLOSSARY) of one total of the Tax file: exactly the Transactions and Split
 * lines it counts in its Tax year, with the way back.
 */
export default async function TaxDrillPage({
  searchParams,
}: {
  searchParams: Promise<PageParams>;
}) {
  const params = await searchParams;
  const [drill, fmt] = await Promise.all([loadDrill(params), getFormatter()]);
  const { year, name, accountName, amounts, chfMinor, unconvertedCount } = drill;

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title={accountName ? `${name} · ${accountName}` : name}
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
