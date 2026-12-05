import Link from 'next/link';
import { BADGE_CLASS } from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import type { LedgerGapRow, LedgerStatementBalanceRow } from '@/server/services/accounts/ledger';

/** The Ledger table's cells, as its Transaction rows lay them out (solid rows on the glass card). */
const CELL = 'px-3 py-2 align-top';
const AMOUNT_CELL = `${CELL} text-right whitespace-nowrap tabular-nums`;
const ROW_CLASS = 'bg-surface';

interface LedgerCheckRowProps {
  row: LedgerStatementBalanceRow | LedgerGapRow;
  accountId: string;
  fmt: Formatter;
  amount: (minor: number) => string;
}

/** A Ledger row that checks the balance without moving it: a Statement balance or a Gap. */
export function LedgerCheckRow({ row, accountId, fmt, amount }: LedgerCheckRowProps) {
  return row.kind === 'gap' ? (
    <GapRow row={row} accountId={accountId} fmt={fmt} />
  ) : (
    <StatementBalanceRow row={row} fmt={fmt} amount={amount} />
  );
}

const SOURCE_TEXT: Record<LedgerStatementBalanceRow['source'], string> = {
  import: "Import's closing balance",
  snapshot: 'Balance snapshot',
};

/**
 * The Bank's balance at the end of its day, beside the computed balance it is checked against;
 * flagged with the difference (computed − Bank) when they disagree (ADR-0014: never re-anchored).
 */
function StatementBalanceRow({
  row,
  fmt,
  amount,
}: {
  row: LedgerStatementBalanceRow;
  fmt: Formatter;
  amount: (minor: number) => string;
}) {
  return (
    <tr className={ROW_CLASS}>
      <td className={`${CELL} whitespace-nowrap text-muted tabular-nums`}>{fmt.date(row.date)}</td>
      <td className={`${CELL} max-w-0 w-full`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-ink-soft">Statement balance</span>
          {row.isMismatch && (
            <span className={BADGE_CLASS.warning}>Differs by {amount(row.differenceMinor)}</span>
          )}
        </div>
        <div className="truncate text-xs text-muted">{SOURCE_TEXT[row.source]}</div>
      </td>
      <td
        colSpan={2}
        className={`${AMOUNT_CELL} ${row.isMismatch ? 'text-warning' : 'text-muted'}`}
      >
        <span className="sr-only">Bank: </span>
        {amount(row.balanceMinor)}
      </td>
      <td className={`${AMOUNT_CELL} text-ink-soft`}>{amount(row.computedMinor)}</td>
    </tr>
  );
}

/** A Gap's days: the balance after it may be missing Transactions; fixed on the Manage tab. */
function GapRow({ row, accountId, fmt }: { row: LedgerGapRow; accountId: string; fmt: Formatter }) {
  const days =
    row.from === row.to ? fmt.date(row.from) : `${fmt.date(row.from)} – ${fmt.date(row.to)}`;
  return (
    <tr className={ROW_CLASS}>
      <td className={`${CELL} whitespace-nowrap text-muted tabular-nums`}>{fmt.date(row.date)}</td>
      <td colSpan={4} className={CELL}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={BADGE_CLASS.warning}>Gap</span>
          <span className="text-ink-soft">No Import covers {days}.</span>
          <Link
            href={accountHref(accountId, { tab: 'manage' })}
            className="font-medium text-accent-ink hover:underline"
          >
            Import a file or add Manual transactions →
          </Link>
        </div>
      </td>
    </tr>
  );
}
