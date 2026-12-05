import type { Metadata } from 'next';
import type { Formatter } from '@/lib/format';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import {
  getClassificationProgress,
  listUnclassifiedGroups,
  type ClassificationProgress,
} from '@/server/services/transactions/unclassified';
import { BulkEditRunProvider } from '@/components/bulk-edit/use-bulk-edit-run';
import { ListStepKeys } from '@/components/list-step-keys';
import { BADGE_CLASS, PAGE_TITLE_CLASS } from '@/components/surface';
import { plural } from '@/lib/reporting/drill-summary';
import { GroupDetail } from './group-detail';
import { GroupList } from './group-list';
import { groupNeighbours, selectedGroupKey } from './view';

export const metadata: Metadata = { title: 'Unclassified · Finance Manager' };

interface UnclassifiedPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function pageNumber(value: string | undefined): number {
  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

/**
 * The classification work queue (spec 60-62, 68) as master / detail: the Unclassified
 * Transactions grouped by normalised description, largest first, on the left; the selected
 * group (`?group=`, else the largest) with its bulk edit on the right. The header says how much
 * is left against the 2% target, and why 2%. Once no group is left, the list's place reports the
 * final figure; a just-emptied group's pane stays beside it, keeping the last edit's Undo.
 *
 * Keyboard: `j` / `k` move between groups, `c` opens Set Category (selecting the whole group if
 * nothing is), and Cmd/Ctrl+Enter applies and goes to the next group. The last edit's report
 * and its Undo live above the detail pane (`BulkEditRunProvider`), so they stay as the next
 * group opens.
 */
export default async function UnclassifiedPage({ searchParams }: UnclassifiedPageProps) {
  const params = await searchParams;
  const page = pageNumber(single(params.page));
  const ctx = await getServiceContext();
  const [progress, groupPage, fmt] = await Promise.all([
    getClassificationProgress(ctx),
    listUnclassifiedGroups(ctx, { page }),
    getFormatter(),
  ]);
  const selectedKey = selectedGroupKey(groupPage.groups, single(params.group));
  const neighbours = groupNeighbours(groupPage.groups, selectedKey, {
    page,
    pageCount: groupPage.pageCount,
  });

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className={PAGE_TITLE_CLASS}>Unclassified</h1>
          <Progress progress={progress} groupCount={groupPage.totalGroups} fmt={fmt} />
        </div>
        <TargetBadge isTargetMet={progress.isTargetMet} />
      </header>

      <BulkEditRunProvider>
        <ListStepKeys previousHref={neighbours.previous} nextHref={neighbours.next} />
        <div className="grid items-start gap-6 md:grid-cols-[18rem_minmax(0,1fr)] lg:grid-cols-[22rem_minmax(0,1fr)]">
          {groupPage.totalGroups > 0 ? (
            <GroupList groupPage={groupPage} selectedKey={selectedKey} fmt={fmt} />
          ) : (
            <QueueDone total={progress.total} />
          )}
          {selectedKey !== undefined && (
            <GroupDetail
              key={selectedKey}
              groupKey={selectedKey}
              fmt={fmt}
              nextHref={neighbours.next}
            />
          )}
        </div>
      </BulkEditRunProvider>
    </section>
  );
}

interface ProgressProps {
  progress: ClassificationProgress;
  groupCount: number;
  fmt: Formatter;
}

function Progress({ progress, groupCount, fmt }: ProgressProps) {
  const { total, unclassified, share, target } = progress;
  return (
    <section aria-label="Classification progress" className="text-sm text-muted">
      <p>
        <span className="font-semibold text-ink tabular-nums">{fmt.percent(share)}</span> of
        Transactions Unclassified{' '}
        <span className="tabular-nums">
          ({unclassified} of {total}, in {groupCount} group{groupCount === 1 ? '' : 's'})
        </span>
        . Target: {fmt.percent(target)} or less, so Analytics&apos; Category figures account for
        nearly every Transaction.
      </p>
    </section>
  );
}

/** The queue once no group is left: the final figure, or that there is nothing to classify yet. */
function QueueDone({ total }: { total: number }) {
  return (
    <p className="text-sm text-muted">
      {total === 0 ? (
        'No Transactions yet: import a statement to an Account.'
      ) : (
        <>
          <span className="font-semibold text-ink tabular-nums">
            {total} of {plural(total, 'Transaction')}
          </span>{' '}
          classified.
        </>
      )}
    </p>
  );
}

/** Where the queue stands against the target: a status, announced when it changes. */
function TargetBadge({ isTargetMet }: { isTargetMet: boolean }) {
  return (
    <p role="status" className={BADGE_CLASS[isTargetMet ? 'positive' : 'warning']}>
      {isTargetMet ? 'Target met' : 'Above target · classify the largest groups first'}
    </p>
  );
}
