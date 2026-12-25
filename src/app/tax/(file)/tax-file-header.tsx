import type { ReactElement } from 'react';
import { AddButton } from '@/components/add-button';
import { PageHeader } from '@/components/page-header';
import { SECONDARY_BUTTON_CLASS } from '@/components/surface';
import { periodDates } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import { taxExportHref } from '@/lib/tax/links';
import type { TaxFile } from '@/server/services/tax';
import { PrintButton } from './print-button';
import { TaxYearField } from './tax-year-field';

interface TaxFileHeaderProps {
  file: TaxFile;
  years: number[];
  currentYear: number;
  fmt: Formatter;
}

/** The page's header: the Tax year and its days, the two ways to take the Tax file out, and Add. */
export function TaxFileHeader({ file, years, currentYear, fmt }: TaxFileHeaderProps): ReactElement {
  const { year, isToDate } = file;
  return (
    <PageHeader
      title="Tax file"
      context={
        <p>
          Tax year {year}
          {isToDate && ' to date'}, {periodDates(file, fmt.date)}
        </p>
      }
      secondary={
        <div className="flex gap-2">
          {/* Not a <Link>: the route answers with a file, there is nothing to prefetch. */}
          <a
            href={taxExportHref(year)}
            download
            className={SECONDARY_BUTTON_CLASS}
            title="Every amount counted in this Tax year, for Excel"
          >
            Export CSV
          </a>
          <PrintButton />
        </div>
      }
      period={<TaxYearField year={year} years={years} currentYear={currentYear} />}
      primary={<AddButton choices={[{ kind: 'tax-group', item: 'Tax group' }]} />}
    />
  );
}
