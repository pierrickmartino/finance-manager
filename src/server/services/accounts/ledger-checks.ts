import { listBalanceSnapshots } from '../balance-snapshots';
import { loadAccountCoverage } from '../completeness/coverage';
import { findAccountGaps } from '../completeness/gaps';
import type { ServiceContext } from '../context';
import { intersect, type DateSpan } from '../reporting/periods';
import type { Account } from '.';

/**
 * The Ledger's checks against the Bank: its Statement balances and Gaps, from what the
 * Completeness check already knows. Neither moves the balance (ADR-0014).
 */

/**
 * A Statement balance at the end of its day, after that day's Transactions: an Import's closing
 * balance dated at its coverage end, or a Balance snapshot of an Account with Transactions.
 */
export interface LedgerStatementBalanceRow {
  kind: 'statementBalance';
  date: string;
  source: 'import' | 'snapshot';
  /** The Bank's balance, in minor units of the Account's Currency. */
  balanceMinor: number;
  /** The Ledger's computed balance at the end of that day. */
  computedMinor: number;
  /** Computed − statement: zero when they agree. */
  differenceMinor: number;
  isMismatch: boolean;
}

/** A Gap (GLOSSARY: Gap) of the Account, clipped to the Period, standing at its first day. */
export interface LedgerGapRow {
  kind: 'gap';
  date: string;
  from: string;
  to: string;
}

export type LedgerCheckRow = LedgerStatementBalanceRow | LedgerGapRow;

interface StatementBalance {
  date: string;
  source: LedgerStatementBalanceRow['source'];
  balanceMinor: number;
}

export interface LedgerChecks {
  statements: StatementBalance[];
  gaps: DateSpan[];
}

const within = (date: string, { from, to }: DateSpan): boolean => date >= from && date <= to;

/**
 * The Account's Statement balances and Gaps within the Period, oldest first, archived or not.
 * Only an Account with an Import format is searched for Gaps, as in the Completeness check.
 */
export async function loadLedgerChecks(
  ctx: ServiceContext,
  account: Account,
  period: DateSpan,
): Promise<LedgerChecks> {
  const [imports, snapshots] = await Promise.all([
    loadAccountCoverage(ctx.db, account.id),
    listBalanceSnapshots(ctx, account.id),
  ]);
  const closings = imports
    .toSorted((a, b) => a.importedAt.getTime() - b.importedAt.getTime())
    .flatMap(({ to, closingBalanceMinor }): StatementBalance[] =>
      to !== null && closingBalanceMinor !== null && within(to, period)
        ? [{ date: to, source: 'import', balanceMinor: closingBalanceMinor }]
        : [],
    );
  // A snapshot of an Account with no Transactions has no computed balance to check against.
  const snapshotBalances = snapshots
    .filter((snapshot) => snapshot.computedMinor !== null && within(snapshot.date, period))
    .map(({ date, balanceMinor }): StatementBalance => ({
      date,
      source: 'snapshot',
      balanceMinor,
    }));
  const gaps =
    account.importFormat === null ? [] : await findAccountGaps(ctx.db, account.id, imports);
  return {
    statements: [...closings, ...snapshotBalances].toSorted((a, b) =>
      a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
    ),
    gaps: gaps.flatMap((gap) => intersect(gap, period) ?? []),
  };
}

/** A row to place, by what it is: Gaps start their day, Statement balances end it. */
type Entry<Row> =
  | { rank: 0; date: string; gap: LedgerGapRow }
  | { rank: 1; date: string; row: Row }
  | { rank: 2; date: string; statement: StatementBalance };

/**
 * The balance-moving rows with the Statement balance and Gap rows placed among them in Ledger
 * order. Each Statement balance is compared with the balance after the last row before it
 * (else the opening balance); the moving rows keep their running balance.
 */
export function withChecks<Row extends { date: string; balanceAfterMinor: number }>(
  rows: readonly Row[],
  openingMinor: number,
  { statements, gaps }: LedgerChecks,
): (Row | LedgerCheckRow)[] {
  const entries: Entry<Row>[] = [
    ...gaps.map((gap) => ({ rank: 0 as const, date: gap.from, gap: gapRow(gap) })),
    ...rows.map((row) => ({ rank: 1 as const, date: row.date, row })),
    ...statements.map((statement) => ({ rank: 2 as const, date: statement.date, statement })),
  ];
  const ordered = entries.toSorted((a, b) =>
    a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.rank - b.rank,
  );
  let balanceMinor = openingMinor;
  return ordered.map((entry) => {
    if (entry.rank === 0) return entry.gap;
    if (entry.rank === 2) return statementRow(entry.statement, balanceMinor);
    balanceMinor = entry.row.balanceAfterMinor;
    return entry.row;
  });
}

const gapRow = ({ from, to }: DateSpan): LedgerGapRow => ({ kind: 'gap', date: from, from, to });

function statementRow(
  statement: StatementBalance,
  computedMinor: number,
): LedgerStatementBalanceRow {
  const differenceMinor = computedMinor - statement.balanceMinor;
  return {
    kind: 'statementBalance',
    ...statement,
    computedMinor,
    differenceMinor,
    isMismatch: differenceMinor !== 0,
  };
}
