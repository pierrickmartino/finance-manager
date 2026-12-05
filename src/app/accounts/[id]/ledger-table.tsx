import Link from 'next/link';
import { Fragment } from 'react';
import { CARD_CLASS } from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import { periodDates, presetLabel } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import type {
  Ledger,
  LedgerBalance,
  LedgerMonth,
  LedgerMovementRow,
  LedgerTransactionRow,
} from '@/server/services/accounts/ledger';
import type { ChfValue } from '@/server/services/fx';
import { ChfLine } from './ledger-chf';
import { LedgerCheckRow } from './ledger-check-row';
import { classificationKindClass } from '../../transactions/transaction-display';
import { classificationText, monthNote, showsMoneyInOut } from './ledger-display';
import { LedgerSummary } from './ledger-summary';

const CELL = 'px-3 py-2 align-top';
const AMOUNT_CELL = `${CELL} text-right whitespace-nowrap tabular-nums`;
/** Rows stay solid on the glass card, so the dense list stays crisp. */
const ROW_CLASS = 'bg-surface';

interface LedgerTableProps {
  ledger: Ledger;
  fmt: Formatter;
}

/**
 * An Account's Ledger (GLOSSARY: Ledger): its rows oldest first between the opening balance on
 * top and the closing balance at the bottom, money in set apart from money out.
 */
export function LedgerTable({ ledger, fmt }: LedgerTableProps) {
  const { currency } = ledger.account;
  const amount = (minor: number) => fmt.amount(minor, { currency });
  return (
    <section aria-labelledby="ledger-title" className="flex flex-col gap-3">
      <p id="ledger-title" className="text-sm text-muted">
        <span className="font-medium text-ink-soft">
          {presetLabel(ledger.preset, ledger.period.to)}
        </span>{' '}
        · {periodDates(ledger.period)}
      </p>
      <LedgerSummary ledger={ledger} fmt={fmt} />
      <div className={`${CARD_CLASS} overflow-x-auto`}>
        <table aria-label="Ledger" className="w-full text-sm">
          <thead className="border-b border-rule text-xs text-muted">
            <tr>
              <th className={`${CELL} text-left font-medium`}>Date</th>
              <th className={`${CELL} text-left font-medium`}>Transaction</th>
              <th className={`${CELL} text-right font-medium`}>Money in</th>
              <th className={`${CELL} text-right font-medium`}>Money out</th>
              <th className={`${CELL} text-right font-medium`}>Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            <BalanceRow
              label="Opening balance"
              balance={ledger.opening}
              chf={ledger.chf ? ledger.chf.opening : undefined}
              fmt={fmt}
              amount={amount}
            />
            {ledger.months.map((month) => (
              <Fragment key={month.key}>
                <MonthRow
                  month={month}
                  showsMoney={showsMoneyInOut(ledger.mode)}
                  fmt={fmt}
                  amount={amount}
                />
                {month.rows.map((row, index) =>
                  row.kind === 'statementBalance' || row.kind === 'gap' ? (
                    <LedgerCheckRow
                      key={`${row.kind}-${row.date}-${index}`}
                      row={row}
                      accountId={ledger.account.id}
                      fmt={fmt}
                      amount={amount}
                    />
                  ) : (
                    <Row key={rowKey(row)} row={row} ledger={ledger} fmt={fmt} amount={amount} />
                  ),
                )}
              </Fragment>
            ))}
            {ledger.rows.length === 0 && (
              <tr className={ROW_CLASS}>
                <td colSpan={5} className={`${CELL} text-muted`}>
                  {ledger.mode === 'snapshots'
                    ? 'No Balance snapshots in this Period.'
                    : 'No Transactions in this Period.'}
                </td>
              </tr>
            )}
            <BalanceRow
              label="Closing balance"
              balance={ledger.closing}
              chf={ledger.chf ? ledger.chf.closing : undefined}
              fmt={fmt}
              amount={amount}
            />
          </tbody>
        </table>
      </div>
    </section>
  );
}

const rowKey = (row: LedgerMovementRow): string =>
  row.kind === 'transaction' ? row.id : `${row.kind}-${row.date}`;

interface RowProps {
  row: LedgerMovementRow;
  ledger: Ledger;
  fmt: Formatter;
  amount: (minor: number) => string;
}

function Row({ row, ledger, fmt, amount }: RowProps) {
  return (
    <tr className={ROW_CLASS}>
      <td className={`${CELL} whitespace-nowrap text-muted tabular-nums`}>{fmt.date(row.date)}</td>
      <td className={`${CELL} max-w-0 w-full`}>
        {row.kind === 'transaction' ? (
          <TransactionCell row={row} ledger={ledger} />
        ) : row.kind === 'snapshot' ? (
          <span className="text-ink-soft">Balance snapshot</span>
        ) : (
          <span className="text-ink-soft">The Account&apos;s opening balance</span>
        )}
      </td>
      <td className={`${AMOUNT_CELL} font-medium text-positive`}>
        {row.amountMinor > 0 ? amount(row.amountMinor) : ''}
      </td>
      <td className={`${AMOUNT_CELL} font-medium`}>
        {row.amountMinor < 0 ? amount(row.amountMinor) : ''}
      </td>
      <td className={`${AMOUNT_CELL} text-ink-soft`}>{amount(row.balanceAfterMinor)}</td>
    </tr>
  );
}

/** A Transaction's name, opening it in the Transaction drawer over the Ledger (ADR-0024). */
function TransactionCell({ row, ledger }: { row: LedgerTransactionRow; ledger: Ledger }) {
  const href = accountHref(ledger.account.id, { period: ledger.preset, selected: row.id });
  return (
    <>
      <Link
        href={href}
        scroll={false}
        // The drawer's ROW_LINK_ATTRIBUTE: focus returns here once it closes.
        data-transaction-row={row.id}
        className="block truncate font-medium hover:underline"
      >
        {row.name || '(no description)'}
      </Link>
      <div className="truncate text-xs text-muted">
        {/* Coloured as in the Transactions list: Transfer and Unclassified stand out. */}
        <span className={classificationKindClass(row.classification.kind)}>
          {classificationText(row.classification)}
        </span>
      </div>
    </>
  );
}

interface MonthRowProps {
  month: LedgerMonth;
  /** False for a snapshot-only Ledger: its months have balances, not money in or out. */
  showsMoney: boolean;
  fmt: Formatter;
  amount: (minor: number) => string;
}

/**
 * A calendar month's heading: its money in, money out and closing balance, counting only the
 * month's days within the Period. A partial first or last month is set apart beside its name,
 * in `muted` ("from 12 Sep", "to date"). A snapshot-only Ledger's month shows its closing balance
 * alone.
 */
function MonthRow({ month, showsMoney, fmt, amount }: MonthRowProps) {
  const note = monthNote(month);
  return (
    <tr className="bg-sunken font-semibold">
      <th scope="rowgroup" colSpan={2} className={`${CELL} text-left`}>
        {fmt.period(month.key)}
        {note && <span className="font-normal text-muted"> · {note}</span>}
      </th>
      <td className={`${AMOUNT_CELL} text-positive`}>
        {showsMoney ? amount(month.moneyInMinor) : ''}
      </td>
      <td className={AMOUNT_CELL}>{showsMoney ? amount(month.moneyOutMinor) : ''}</td>
      <td className={AMOUNT_CELL}>{amount(month.closing.balanceMinor)}</td>
    </tr>
  );
}

interface BalanceRowProps {
  label: string;
  balance: LedgerBalance;
  /** Its CHF value (null: no FX rate); left out for a CHF Account. */
  chf?: ChfValue | null;
  fmt: Formatter;
  amount: (minor: number) => string;
}

/** The opening or closing balance: the computed balance at the end of its day (ADR-0014). */
function BalanceRow({ label, balance, chf, fmt, amount }: BalanceRowProps) {
  return (
    <tr className={`${ROW_CLASS} font-semibold`}>
      <td className={`${CELL} whitespace-nowrap font-normal text-muted tabular-nums`}>
        {fmt.date(balance.date)}
      </td>
      <th scope="row" colSpan={3} className={`${CELL} text-left`}>
        {label}
      </th>
      <td className={AMOUNT_CELL}>
        {amount(balance.balanceMinor)}
        {chf !== undefined && <ChfLine chf={chf} fmt={fmt} />}
      </td>
    </tr>
  );
}
