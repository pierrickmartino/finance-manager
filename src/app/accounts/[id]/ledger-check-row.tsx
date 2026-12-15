import Link from 'next/link';
import { BADGE_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import type { LedgerGapRow, LedgerStatementBalanceRow } from '@/server/services/accounts/ledger';
import {
  AMOUNT_CELL,
  CELL,
  manageSectionHref,
  PHONE,
  ROW_CLASS,
  SpanningCell,
  WIDE,
} from './ledger-cells';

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
 * The Bank's balance at the end of its day, named and shown in the row, beside the computed
 * balance it is checked against in the Balance column; flagged with the difference
 * (computed − Bank) when they disagree (ADR-0014: never re-anchored). Neither is money in or out.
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
      <td className={`${WIDE} ${CELL} whitespace-nowrap text-muted tabular-nums`}>
        {fmt.date(row.date)}
      </td>
      <td className={`${CELL} max-w-0 w-full`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-ink-soft">Statement balance</span>
          {row.isMismatch && (
            <span className={BADGE_CLASS.warning}>Differs by {amount(row.differenceMinor)}</span>
          )}
        </div>
        <div className="text-xs text-muted">
          <span className={`${PHONE} tabular-nums`}>{fmt.date(row.date)} · </span>
          {SOURCE_TEXT[row.source]}:{' '}
          <span className={`tabular-nums ${row.isMismatch ? 'text-warning' : 'text-ink-soft'}`}>
            {amount(row.balanceMinor)}
          </span>
        </div>
      </td>
      <td className={WIDE} />
      <td className={WIDE} />
      <td className={`${AMOUNT_CELL} text-ink-soft`}>
        <span className="sr-only">Computed: </span>
        {amount(row.computedMinor)}
      </td>
    </tr>
  );
}

/** A Gap's days: the balance after it may be missing Transactions; fixed on the Manage tab's Import form. */
function GapRow({ row, accountId, fmt }: { row: LedgerGapRow; accountId: string; fmt: Formatter }) {
  const days =
    row.from === row.to ? fmt.date(row.from) : `${fmt.date(row.from)} – ${fmt.date(row.to)}`;
  return (
    <tr className={ROW_CLASS}>
      <td className={`${WIDE} ${CELL} whitespace-nowrap text-muted tabular-nums`}>
        {fmt.date(row.date)}
      </td>
      <SpanningCell wide={4} phone={2} className={CELL}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={BADGE_CLASS.warning}>Gap</span>
          <span className="text-ink-soft">No Import covers {days}.</span>
          <Link
            href={manageSectionHref(accountId, 'import-file')}
            className="font-medium text-accent-ink hover:underline"
          >
            Import a file or add Manual transactions →
          </Link>
        </div>
      </SpanningCell>
    </tr>
  );
}
