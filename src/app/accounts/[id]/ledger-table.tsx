import { TransactionAmount } from '@/components/transaction-amount';
import { InnerGoLink, InnerLink } from '@/components/inner-link';
import { Fragment } from 'react';
import { CARD_CLASS, ROW_LINK_CLASS } from '@/components/surface';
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
import { ChfLine, MissingRateNote } from './ledger-chf';
import { LedgerCheckRow } from './ledger-check-row';
import {
  AMOUNT_CELL,
  amountTone,
  CELL,
  PHONE,
  ROW_ANCHOR_CLASS,
  ROW_CLASS,
  SpanningCell,
  STICKY_HEAD_CLASS,
  STICKY_MONTH_CLASS,
  WIDE,
} from './ledger-cells';
import { classificationKindClass } from '../../transactions/transaction-display';
import { classificationText, foldQuietMonths, monthNote, showsMoneyInOut } from './ledger-display';
import { LedgerSummary } from './ledger-summary';

interface LedgerTableProps {
  ledger: Ledger;
  /** The Transaction open in the Transaction drawer, marked in its row; blank for none. */
  selected: string;
  fmt: Formatter;
}

/**
 * An Account's Ledger (GLOSSARY: Ledger): its rows oldest first between the opening balance on
 * top and the closing balance at the bottom, money in set apart from money out. Months without
 * rows fold into one quiet row; on a phone each row is its name and its amount. The Ledger holds
 * one Currency, so its table names it once, in the head, and its figures stand bare.
 */
export function LedgerTable({ ledger, selected, fmt }: LedgerTableProps) {
  const { currency } = ledger.account;
  const amount = (minor: number) => fmt.amount(minor, { currency, hasCurrencyCode: false });
  const showsMoney = showsMoneyInOut(ledger.mode);
  return (
    <section aria-labelledby="ledger-title" className="flex flex-col gap-3">
      <h2 id="ledger-title" className="sr-only">
        Ledger
      </h2>
      <p className="text-sm text-muted">
        <span className="font-medium text-ink-soft">
          {presetLabel(ledger.preset, ledger.period.to)}
        </span>{' '}
        · {periodDates(ledger.period, fmt.date)}
      </p>
      <LedgerSummary ledger={ledger} fmt={fmt} />
      <MissingRateNote ledger={ledger} fmt={fmt} />
      <div
        // Focusable, so a keyboard can scroll it should a long amount ever overflow (zoomed in).
        tabIndex={0}
        role="region"
        aria-label="Ledger rows"
        className={`${CARD_CLASS} relative max-sm:overflow-x-auto sm:overflow-clip`}
      >
        <table aria-label="Ledger" className="w-full text-sm">
          <thead className={`${STICKY_HEAD_CLASS} border-b border-rule text-xs text-muted`}>
            <tr>
              <th className={`${WIDE} ${CELL} text-left font-medium`}>Date</th>
              <th className={`${CELL} w-full text-left font-medium`}>
                Transaction <span className="font-normal">· amounts in {currency}</span>
              </th>
              <th className={`${WIDE} ${CELL} text-right font-medium whitespace-nowrap`}>
                Money in
              </th>
              <th className={`${WIDE} ${CELL} text-right font-medium whitespace-nowrap`}>
                Money out
              </th>
              <th className={`${WIDE} ${CELL} text-right font-medium`}>Balance</th>
              <th className={`${PHONE} ${CELL} text-right font-medium`}>Amount</th>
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
            {ledger.rows.length === 0 ? (
              <EmptyRow ledger={ledger} fmt={fmt} />
            ) : (
              foldQuietMonths(ledger.months).map((group) =>
                group.kind === 'quiet' ? (
                  <QuietMonthsRow
                    key={group.first.key}
                    first={group.first}
                    last={group.last}
                    mode={ledger.mode}
                    fmt={fmt}
                    amount={amount}
                  />
                ) : (
                  <Fragment key={group.month.key}>
                    <MonthRow
                      month={group.month}
                      showsMoney={showsMoney}
                      fmt={fmt}
                      amount={amount}
                    />
                    {group.month.rows.map((row, index) =>
                      row.kind === 'statementBalance' || row.kind === 'gap' ? (
                        <LedgerCheckRow
                          key={`${row.kind}-${row.date}-${index}`}
                          row={row}
                          ledger={ledger}
                          fmt={fmt}
                          amount={amount}
                        />
                      ) : (
                        <Row
                          key={rowKey(row)}
                          row={row}
                          ledger={ledger}
                          isSelected={row.kind === 'transaction' && row.id === selected}
                          fmt={fmt}
                          amount={amount}
                        />
                      ),
                    )}
                  </Fragment>
                ),
              )
            )}
            <BalanceRow
              id={LEDGER_END_ID}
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

/** The closing balance's row, which "Latest" jumps to. */
export const LEDGER_END_ID = 'ledger-end';

const rowKey = (row: LedgerMovementRow): string =>
  row.kind === 'transaction' ? row.id : `${row.kind}-${row.date}`;

/**
 * The row of an empty Period: says so, and where the Account's data is, with the way to All time
 * when the latest Transaction or Balance snapshot falls before the Period.
 */
function EmptyRow({ ledger, fmt }: { ledger: Ledger; fmt: Formatter }) {
  const isSnapshots = ledger.mode === 'snapshots';
  const { latestDate } = ledger;
  const showsWayBack = ledger.preset !== 'all-time' && latestDate !== null;
  return (
    <tr className={ROW_CLASS}>
      <SpanningCell wide={5} phone={2} className={`${CELL} text-muted`}>
        {isSnapshots ? 'No Balance snapshots in this Period.' : 'No Transactions in this Period.'}
        {showsWayBack && (
          <>
            {' '}
            The latest {isSnapshots ? 'Balance snapshot' : 'Transaction'} is on{' '}
            <span className="tabular-nums">{fmt.date(latestDate)}</span>.{' '}
            <InnerGoLink
              href={accountHref(ledger.account.id, { period: 'all-time', tile: 'ledger' })}
              scroll={false}
            >
              See All time
            </InnerGoLink>
          </>
        )}
      </SpanningCell>
    </tr>
  );
}

interface RowProps {
  row: LedgerMovementRow;
  ledger: Ledger;
  isSelected: boolean;
  fmt: Formatter;
  amount: (minor: number) => string;
}

/**
 * A row that moves the balance. Only a Transaction is money in or out: the Account's opening
 * balance ("Account opened") counts in the balance alone, so the columns add up to the summary.
 */
function Row({ row, ledger, isSelected, fmt, amount }: RowProps) {
  const isMoney = row.kind !== 'accountOpening';
  const moneyIn = isMoney && row.amountMinor > 0 ? amount(row.amountMinor) : '';
  const moneyOut = isMoney && row.amountMinor < 0 ? amount(row.amountMinor) : '';
  return (
    <tr
      aria-current={isSelected ? 'true' : undefined}
      className={`${isSelected ? 'bg-accent-tint' : ROW_CLASS} ${
        // The Transaction's link covers its row (`after:inset-0`), so the whole row opens it.
        row.kind === 'transaction' ? `relative ${isSelected ? '' : 'hover:bg-sunken'}` : ''
      }`}
    >
      <td className={`${WIDE} ${CELL} whitespace-nowrap text-muted tabular-nums`}>
        {fmt.date(row.date)}
      </td>
      <td className={`${CELL} max-w-0 w-full`}>
        {row.kind === 'transaction' ? (
          <TransactionCell row={row} ledger={ledger} fmt={fmt} />
        ) : (
          <>
            <span className="text-ink-soft">
              {row.kind === 'snapshot' ? 'Balance snapshot' : 'Account opened'}
            </span>
            <PhoneDate date={row.date} fmt={fmt} />
          </>
        )}
      </td>
      <td className={`${WIDE} ${AMOUNT_CELL} font-medium text-positive`}>{moneyIn}</td>
      <td className={`${WIDE} ${AMOUNT_CELL} font-medium`}>{moneyOut}</td>
      <td className={`${WIDE} ${AMOUNT_CELL} text-ink-soft`}>{amount(row.balanceAfterMinor)}</td>
      <td className={`${PHONE} ${AMOUNT_CELL}`}>
        {isMoney && (
          <div className="font-medium">
            <TransactionAmount
              minor={row.amountMinor}
              currency={ledger.account.currency}
              fmt={fmt}
              hasCurrencyCode={false}
            />
          </div>
        )}
        <div className={isMoney ? 'text-xs text-muted' : 'text-ink-soft'}>
          {amount(row.balanceAfterMinor)}
        </div>
      </td>
    </tr>
  );
}

/** A row's date, on a phone, where the Date column is folded into the row's second line. */
function PhoneDate({ date, fmt }: { date: string; fmt: Formatter }) {
  return (
    <div className={`${PHONE} text-xs font-normal text-muted tabular-nums`}>{fmt.date(date)}</div>
  );
}

/**
 * A Transaction's name, opening it in the Transaction drawer over the Ledger (ADR-0024), with its
 * classification under it (and its date, on a phone). The full name shows on hover when cut.
 */
function TransactionCell({
  row,
  ledger,
  fmt,
}: {
  row: LedgerTransactionRow;
  ledger: Ledger;
  fmt: Formatter;
}) {
  const href = accountHref(ledger.account.id, { period: ledger.preset, selected: row.id });
  const name = row.name || '(no description)';
  return (
    <>
      <InnerLink
        href={href}
        scroll={false}
        // The drawer's ROW_LINK_ATTRIBUTE: focus returns here once it closes.
        data-transaction-row={row.id}
        title={name}
        className={`block truncate font-medium after:absolute after:inset-0 ${ROW_LINK_CLASS}`}
      >
        {name}
      </InnerLink>
      <div className="truncate text-xs text-muted">
        <span className={`${PHONE} tabular-nums`}>{fmt.date(row.date)} · </span>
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
 * in `muted` ("from 12 Sep", "to date"). The balance is named, since it stands above the rows that
 * lead to it. On a phone the money in and out fold under the month's name; a snapshot-only
 * Ledger's month has none.
 */
function MonthRow({ month, showsMoney, fmt, amount }: MonthRowProps) {
  const note = monthNote(month);
  return (
    <tr className={`${STICKY_MONTH_CLASS} bg-sunken font-semibold`}>
      <SpanningCell wide={2} phone={1} scope="rowgroup" className={`${CELL} text-left`}>
        {fmt.period(month.key)}
        {note && <span className="font-normal text-muted"> · {note}</span>}
        {showsMoney && (
          <div className={`${PHONE} text-xs font-normal text-muted tabular-nums`}>
            In {amount(month.moneyInMinor)} · Out {amount(-month.moneyOutMinor || 0)}
          </div>
        )}
      </SpanningCell>
      <td className={`${WIDE} ${AMOUNT_CELL} ${amountTone(month.moneyInMinor, 'text-positive')}`}>
        {showsMoney ? amount(month.moneyInMinor) : ''}
      </td>
      <td className={`${WIDE} ${AMOUNT_CELL} ${amountTone(month.moneyOutMinor)}`}>
        {showsMoney ? amount(-month.moneyOutMinor || 0) : ''}
      </td>
      <td className={AMOUNT_CELL}>
        <span className="text-xs font-normal text-muted">
          {month.isToDate ? 'now at' : 'closes at'}
        </span>{' '}
        {amount(month.closing.balanceMinor)}
      </td>
    </tr>
  );
}

interface QuietMonthsRowProps {
  first: LedgerMonth;
  last: LedgerMonth;
  mode: Ledger['mode'];
  fmt: Formatter;
  amount: (minor: number) => string;
}

/**
 * A run of months without rows, folded into one quiet row: their span, "no Transactions" and the
 * balance they end on, unchanged since the month before.
 */
function QuietMonthsRow({ first, last, mode, fmt, amount }: QuietMonthsRowProps) {
  const span =
    first.key === last.key
      ? fmt.period(first.key)
      : `${fmt.period(first.key)} – ${fmt.period(last.key)}`;
  const note = monthNote({
    period: { from: first.period.from, to: last.period.to },
    isPartialStart: first.isPartialStart,
    isToDate: last.isToDate,
  });
  const nothing = mode === 'snapshots' ? 'no Balance snapshots' : 'no Transactions';
  return (
    <tr className="bg-sunken text-muted">
      <SpanningCell wide={4} phone={1} scope="rowgroup" className={`${CELL} text-left font-medium`}>
        {span}
        <span className="font-normal">
          {note && <> · {note}</>} · {nothing}
        </span>
      </SpanningCell>
      <td className={AMOUNT_CELL}>{amount(last.closing.balanceMinor)}</td>
    </tr>
  );
}

interface BalanceRowProps {
  /** The row's id, for a link to jump to. */
  id?: string;
  label: string;
  balance: LedgerBalance;
  /** Its CHF value (null: no FX rate); left out for a CHF Account. */
  chf?: ChfValue | null;
  fmt: Formatter;
  amount: (minor: number) => string;
}

/** The opening or closing balance: the computed balance at the end of its day (ADR-0014). */
function BalanceRow({ id, label, balance, chf, fmt, amount }: BalanceRowProps) {
  return (
    <tr id={id} className={`${ROW_CLASS} ${ROW_ANCHOR_CLASS} font-semibold`}>
      <td className={`${WIDE} ${CELL} whitespace-nowrap font-normal text-muted tabular-nums`}>
        {fmt.date(balance.date)}
      </td>
      <SpanningCell wide={3} phone={1} scope="row" className={`${CELL} text-left`}>
        {label}
        <PhoneDate date={balance.date} fmt={fmt} />
      </SpanningCell>
      <td className={AMOUNT_CELL}>
        {amount(balance.balanceMinor)}
        {chf !== undefined && <ChfLine chf={chf} fmt={fmt} />}
      </td>
    </tr>
  );
}
