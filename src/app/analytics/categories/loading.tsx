import { PageHeader } from '@/components/page-header';
import type { ReactElement } from 'react';
import { PLACEHOLDER_CLASS } from '@/components/surface';
import { CATEGORIES_PER_INTERVAL } from '@/server/services/analytics';
import { TablePlaceholder } from './table-placeholder';

/**
 * Shown the moment Categories per interval opens, until its shell renders: the page's own layout,
 * its header with the title and quiet blocks for the Period's dates and control, then the table's
 * placeholder, the one the shell keeps while the table streams in, so nothing moves.
 */
export default function Loading(): ReactElement {
  return (
    <section
      aria-label={`Loading ${CATEGORIES_PER_INTERVAL}`}
      aria-busy="true"
      className="flex flex-col gap-6"
    >
      <PageHeader
        isLoading
        title={CATEGORIES_PER_INTERVAL}
        context={<div className={`${PLACEHOLDER_CLASS} h-3 w-36`} />}
        period={<div className={`${PLACEHOLDER_CLASS} h-8 w-72 max-w-full`} />}
      />
      <TablePlaceholder />
    </section>
  );
}
