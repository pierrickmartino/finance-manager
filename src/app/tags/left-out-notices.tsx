import Link from 'next/link';
import type { ReactElement } from 'react';
import { INFO_NOTICE_CLASS, WARNING_NOTICE_CLASS, TEXT_LINK_CLASS } from '@/components/surface';
import { leftOutForFx } from '@/lib/reporting/drill-summary';
import type { TagLeftOut } from '@/server/services/tags';
import { transferSidesLeftOut, unconvertedTagHref } from './left-out';

interface LeftOutNoticesProps {
  tagId: string;
  leftOut: TagLeftOut;
}

/**
 * What a Tag total leaves out over the Period, each said only when there is some: its Transfer
 * sides, never counted, and the Transactions with no FX rate yet, linked to see them.
 */
export function LeftOutNotices({ tagId, leftOut }: LeftOutNoticesProps): ReactElement | null {
  const { dates, transferSideCount, unconvertedCount } = leftOut;
  if (transferSideCount === 0 && unconvertedCount === 0) return null;
  return (
    <div className="flex flex-col gap-2 px-4 pb-4">
      {unconvertedCount > 0 && (
        <p role="status" className={`${WARNING_NOTICE_CLASS} text-sm`}>
          {leftOutForFx(unconvertedCount, 'Transaction')}{' '}
          <Link href={unconvertedTagHref(tagId, dates)} className={TEXT_LINK_CLASS}>
            See {unconvertedCount === 1 ? 'it' : 'them'} in Transactions
          </Link>
        </p>
      )}
      {transferSideCount > 0 && (
        <p className={INFO_NOTICE_CLASS}>{transferSidesLeftOut(transferSideCount)}</p>
      )}
    </div>
  );
}
