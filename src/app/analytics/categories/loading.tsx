import type { ReactElement } from 'react';
import { PAGE_TITLE_CLASS, PLACEHOLDER_CLASS } from '@/components/surface';
import { CATEGORIES_PER_INTERVAL } from '@/server/services/analytics';
import { PERIOD_HEADER_CLASS } from '../page-grid';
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
      className="flex flex-col gap-5"
    >
      <header className={PERIOD_HEADER_CLASS}>
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h1 className={PAGE_TITLE_CLASS}>{CATEGORIES_PER_INTERVAL}</h1>
          <div className={`${PLACEHOLDER_CLASS} h-3 w-36`} />
        </div>
        <div className={`${PLACEHOLDER_CLASS} h-8 w-72 max-w-full`} />
      </header>
      <TablePlaceholder />
    </section>
  );
}
