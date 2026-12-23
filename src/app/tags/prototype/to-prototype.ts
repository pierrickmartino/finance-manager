import type { ServiceContext } from '@/server/services/context';
import { runReportQuery } from '@/server/services/reporting';
import { getTagDates, getTagReport, type Tag } from '@/server/services/tags';
import { listTransactions } from '@/server/services/transactions';
import { tagsHref, type TagsPageLocation } from '@/lib/tags/location';
import { tagDrillHref } from '../drill-links';
import type { ProtoTag } from './model';

const RECENT = 6;

/** PROTOTYPE: every Tag's whole report, about ten queries each; fine in dev only. */
export async function toPrototype(
  ctx: ServiceContext,
  today: string,
  tags: readonly Tag[],
  location: TagsPageLocation,
): Promise<ProtoTag[]> {
  const read = async (tag: Tag): Promise<ProtoTag> => {
    const here = { ...location, tagId: tag.id };
    const [report, dates, recent] = await Promise.all([
      getTagReport(ctx, today, location.period, tag.id),
      getTagDates(ctx, tag.id),
      listTransactions(ctx, { tagId: tag.id, pageSize: RECENT }),
    ]);
    const byMonth = await runReportQuery(ctx, { ...report.queries.total, rows: 'month' });
    return {
      id: tag.id,
      name: tag.name,
      totalMinor: report.totalMinor,
      outMinor: report.outMinor,
      inMinor: report.inMinor,
      count: report.transactionCount,
      dates,
      leftOutCount: report.leftOut.transferSideCount + report.leftOut.unconvertedCount,
      months: byMonth.rows.flatMap((row, index) => {
        const netMinor = byMonth.rowTotals[index];
        if (netMinor === null || netMinor === undefined || !row.key) return [];
        const href = tagDrillHref(here, byMonth.query, { row: row.key });
        return [{ key: row.key, netMinor, href }];
      }),
      categories: report.categories.map(({ categoryId, label, totalMinor }) => ({
        id: categoryId ?? 'unclassified',
        label,
        totalMinor,
        href: tagDrillHref(here, report.queries.byCategory, { row: categoryId }),
      })),
      recent: recent.transactions.map((transaction) => ({
        id: transaction.id,
        date: transaction.bookingDate,
        description: transaction.payee?.name ?? (transaction.rawDescription || '(no description)'),
        account: transaction.accountName,
        amountMinor: transaction.amountMinor,
        currency: transaction.currency,
      })),
      totalHref: tagDrillHref(here, report.queries.total),
      transactionsHref: `/transactions?tagId=${tag.id}`,
      editHref: tagsHref(here),
    };
  };
  return Promise.all(tags.map(read));
}
