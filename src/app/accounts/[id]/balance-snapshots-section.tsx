import type { Formatter } from '@/lib/format';
import { ConfirmActionButton } from '@/app/imports/confirm-action-button';
import type { Account } from '@/server/services/accounts';
import type { SnapshotCheck } from '@/server/services/balance-snapshots';
import { deleteBalanceSnapshotAction } from './actions';
import {
  DATA_CELL_CLASS as CELL,
  DATA_HEAD_CLASS as HEAD,
  DATA_PHONE_LINE_CLASS,
  DATA_WIDE_CLASS as WIDE,
  DataTable,
} from '@/components/data-table';
import { SECTION_TITLE_CLASS } from '@/components/surface';

interface BalanceSnapshotsSectionProps {
  account: Account;
  snapshots: SnapshotCheck[];
  fmt: Formatter;
}

function checkLabel(check: SnapshotCheck, fmt: Formatter, currency: string): string {
  if (check.computedMinor === null) return 'Not checked: no Transactions';
  if (!check.isMismatch) return 'Matches';
  return `Differs by ${fmt.amount(check.differenceMinor ?? 0, { currency })}`;
}

/**
 * An Account's Balance snapshots (spec 42–44), each checked against the computed balance. They
 * are added from the Account page's Add button, in the Add drawer. On a phone the check stands
 * under the snapshot's balance.
 */
export function BalanceSnapshotsSection({ account, snapshots, fmt }: BalanceSnapshotsSectionProps) {
  const { currency } = account;
  return (
    <section aria-labelledby="balance-snapshots" className="flex flex-col gap-3">
      <h2 id="balance-snapshots" className={SECTION_TITLE_CLASS}>
        Balance snapshots
      </h2>
      {snapshots.length === 0 ? (
        <p className="text-sm text-muted">No Balance snapshots yet.</p>
      ) : (
        <DataTable
          label="Balance snapshots"
          head={
            <>
              <th className={HEAD}>Date</th>
              <th className={`${HEAD} text-right`}>Snapshot</th>
              <th className={`${WIDE} ${HEAD} text-right`}>Computed</th>
              <th className={`${WIDE} ${HEAD}`}>Check</th>
              <th className={HEAD}>
                <span className="sr-only">Actions</span>
              </th>
            </>
          }
        >
          {snapshots.map((check) => (
            <tr key={check.id}>
              <td className={`${CELL} whitespace-nowrap text-muted tabular-nums`}>
                {fmt.date(check.date)}
              </td>
              <td className={`${CELL} text-right whitespace-nowrap tabular-nums`}>
                {fmt.amount(check.balanceMinor, { currency })}
                <div className={`${DATA_PHONE_LINE_CLASS} whitespace-normal`}>
                  <span className={check.isMismatch ? 'font-medium text-warning' : undefined}>
                    {checkLabel(check, fmt, currency)}
                  </span>
                </div>
              </td>
              <td className={`${WIDE} ${CELL} text-right whitespace-nowrap tabular-nums`}>
                {check.computedMinor === null ? (
                  <span className="text-muted">—</span>
                ) : (
                  fmt.amount(check.computedMinor, { currency })
                )}
              </td>
              <td
                className={`${WIDE} ${CELL} ${check.isMismatch ? 'font-medium text-warning' : ''}`}
              >
                {checkLabel(check, fmt, currency)}
              </td>
              <td className={`${CELL} text-right`}>
                <ConfirmActionButton
                  label="Delete"
                  look="row"
                  ariaLabel={`Delete Balance snapshot of ${fmt.date(check.date)}`}
                  confirmMessage={`Delete the Balance snapshot of ${fmt.date(check.date)}, ${fmt.amount(check.balanceMinor, { currency })}?`}
                  action={deleteBalanceSnapshotAction.bind(null, account.id, check.id)}
                />
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </section>
  );
}
