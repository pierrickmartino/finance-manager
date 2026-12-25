import type { Metadata } from 'next';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { PageHeader } from '@/components/page-header';
import { SECONDARY_BUTTON_CLASS } from '@/components/surface';
import type { PageParams } from '@/lib/list-location';
import { taxExportHref } from '@/lib/tax/links';
import { taxYearOf, yearOf } from '@/lib/tax/year';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { swissToday } from '@/server/services/fx/dates';
import { listCategoryMarks, listTaxYears, readTaxFile } from '@/server/services/tax';
import { BalancesSection } from './balances-section';
import { CategoryMarks } from './category-marks';
import { ContributionsSection } from './contributions-section';
import { FxRatesSection } from './fx-rates-section';
import { MortgageInterestSection } from './mortgage-interest-section';
import { PrintButton } from './print-button';
import { PrintSummary } from './print-summary';
import { ProblemsSection } from './problems-section';
import { CreateTaxGroupForm } from './tax-group-forms';
import { TaxGroupSection } from './tax-group-section';
import { TaxYearField } from './tax-year-field';
import { UngroupedSection } from './ungrouped-section';

export const metadata: Metadata = { title: 'Tax file · Finance Manager' };

/**
 * The Tax file (GLOSSARY, ADR-0057) of one Tax year (`?year=`), the last complete one unless the
 * URL names another: what is incomplete in its data, the user's own Tax groups with their totals in
 * CHF, the Mortgage interest, the 3a contributions, what the household held and owed on the year's
 * last day, the Tax FX rates to enter, every Category with the Tax group it is marked with, then the
 * Categories with none. Tax groups are added in the Add drawer (`?add=tax-group`, ADR-0046).
 * Printing it gives `PrintSummary` instead.
 */
export default async function TaxFilePage({ searchParams }: { searchParams: Promise<PageParams> }) {
  const ctx = await getServiceContext();
  const today = swissToday();
  const [params, years] = await Promise.all([searchParams, listTaxYears(ctx, { today })]);
  const [file, categories, fmt] = await Promise.all([
    readTaxFile(ctx, { year: taxYearOf(params.year, years, today), today }),
    listCategoryMarks(ctx),
    getFormatter(),
  ]);
  const hasTaxGroups = file.taxGroups.length > 0;

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title="Tax file"
        context={
          <p>
            Tax year {file.year}
            {file.isToDate && ' to date'}, {fmt.date(file.from)} to {fmt.date(file.to)}
          </p>
        }
        secondary={
          <div className="flex gap-2">
            {/* Not a <Link>: the route answers with a file, there is nothing to prefetch. */}
            <a
              href={taxExportHref(file.year)}
              download
              className={SECONDARY_BUTTON_CLASS}
              title="Every amount counted in this Tax year, for Excel"
            >
              Export CSV
            </a>
            <PrintButton />
          </div>
        }
        period={<TaxYearField year={file.year} years={years} currentYear={yearOf(today)} />}
        primary={<AddButton choices={[{ kind: 'tax-group', item: 'Tax group' }]} />}
      />

      <ProblemsSection problems={file.problems} fmt={fmt} />
      <TaxGroupSection taxGroups={file.taxGroups} year={file.year} fmt={fmt} />
      <MortgageInterestSection mortgages={file.mortgageInterest} year={file.year} fmt={fmt} />
      <ContributionsSection contributions={file.contributions} year={file.year} fmt={fmt} />
      <BalancesSection file={file} fmt={fmt} />
      <FxRatesSection file={file} fmt={fmt} />
      {hasTaxGroups && <CategoryMarks categories={categories} taxGroups={file.taxGroups} />}
      <UngroupedSection categories={file.ungroupedCategories} year={file.year} fmt={fmt} />
      <p className="max-w-3xl text-xs text-muted">
        A private worksheet for your tax return. It calculates no tax and does not say what is
        deductible.
      </p>

      <AddDrawer
        kind="tax-group"
        title="Add Tax group"
        description="A heading of your own tax return. Mark Categories with it to see its total."
      >
        <CreateTaxGroupForm />
      </AddDrawer>

      <PrintSummary file={file} fmt={fmt} />
    </section>
  );
}
