import { InnerLink } from '@/components/inner-link';
import { BADGE_CLASS, TEXT_LINK_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { accountAddHref, manageSectionHref, snapshotRowId } from '@/lib/accounts/links';
import type {
  Ledger,
  LedgerGapRow,
  LedgerStatementBalanceRow,
} from '@/server/services/accounts/ledger';
import {
  AMOUNT_CELL,
  CELL,
  PHONE,
  ROW_ANCHOR_CLASS,
  ROW_CLASS,
  SpanningCell,
  WIDE,
} from './ledger-cells';

interface LedgerCheckRowProps {
  row: LedgerStatementBalanceRow | LedgerGapRow;
  ledger: Ledger;
  fmt: Formatter;
  /** An amount as the table's columns write it, without its Currency. */
  amount: (minor: number) => string;
}

/** A Ledger row that checks the balance without moving it: a Statement balance or a Gap. */
export function LedgerCheckRow({ row, ledger, fmt, amount }: LedgerCheckRowProps) {
  return row.kind === 'gap' ? (
    <GapRow row={row} ledger={ledger} fmt={fmt} />
  ) : (
    <StatementBalanceRow row={row} ledger={ledger} fmt={fmt} amount={amount} />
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
  ledger,
  fmt,
  amount,
}: {
  row: LedgerStatementBalanceRow;
  ledger: Ledger;
  fmt: Formatter;
  amount: (minor: number) => string;
}) {
  // Within a sentence an amount keeps its Currency.
  const said = (minor: number) => fmt.amount(minor, { currency: ledger.account.currency });
  return (
    <tr
      // A Balance snapshot's mismatch notice links here.
      id={row.source === 'snapshot' ? snapshotRowId(row.date) : undefined}
      className={`${ROW_CLASS} ${ROW_ANCHOR_CLASS} target:bg-accent-tint`}
    >
      <td className={`${WIDE} ${CELL} whitespace-nowrap text-muted tabular-nums`}>
        {fmt.date(row.date)}
      </td>
      <td className={`${CELL} max-w-0 w-full`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-ink-soft">Statement balance</span>
          {row.isMismatch && (
            <span className={BADGE_CLASS.warning}>Differs by {said(row.differenceMinor)}</span>
          )}
        </div>
        <div className="text-xs text-muted">
          <span className={`${PHONE} tabular-nums`}>{fmt.date(row.date)} · </span>
          {SOURCE_TEXT[row.source]}:{' '}
          <span className={`tabular-nums ${row.isMismatch ? 'text-warning' : 'text-ink-soft'}`}>
            {said(row.balanceMinor)}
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

/** A Gap's days: the balance after it may be missing Transactions; an Import or Manual transactions fill it. */
function GapRow({ row, ledger, fmt }: { row: LedgerGapRow; ledger: Ledger; fmt: Formatter }) {
  const accountId = ledger.account.id;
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
          <InnerLink
            href={manageSectionHref(accountId, 'import-file')}
            className={`font-medium ${TEXT_LINK_CLASS}`}
          >
            Import a file
          </InnerLink>
          <span className="text-muted">or</span>
          <InnerLink
            href={accountAddHref(accountId, 'manual-transaction', { period: ledger.preset })}
            scroll={false}
            className={`font-medium ${TEXT_LINK_CLASS}`}
          >
            add a Manual transaction
          </InnerLink>
        </div>
      </SpanningCell>
    </tr>
  );
}
