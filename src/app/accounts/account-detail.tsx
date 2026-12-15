import { BASE_CURRENCY } from '@/server/services/fx/constants';
import Link from 'next/link';
import {
  CARD_CLASS,
  HEADLINE_AMOUNT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import { ACCOUNT_KIND_LABELS, IMPORT_FORMAT_LABELS } from '@/server/services/accounts';
import type { AccountBalance } from '@/server/services/accounts/balances';
import type { SnapshotCheck } from '@/server/services/balance-snapshots';
import { DETAIL_HEADING_ID } from './detail-heading';
import { AccountMismatchNotice } from './snapshot-mismatches';
import { isOpenOn } from './view';

/** The selected Account's balance on an earlier date, when it had one. */
export interface EarlierBalance {
  label: string;
  date: string;
  balance: AccountBalance | undefined;
}

interface AccountDetailProps {
  balance: AccountBalance;
  earlier: EarlierBalance[];
  /** The Account's Balance snapshot mismatches. */
  mismatches: SnapshotCheck[];
  /** Today in Switzerland: the balance's date is named when it is another day. */
  today: string;
  fmt: Formatter;
}

/**
 * The detail pane: the selected Account's balance on the shown date (in its Currency and in
 * CHF), its facts and its balance on a few earlier dates.
 */
export function AccountDetail({ balance, earlier, mismatches, today, fmt }: AccountDetailProps) {
  const { account } = balance;
  const isOpen = isOpenOn(balance);
  const money = (minor: number) => fmt.amount(minor, { currency: account.currency });
  const facts: [string, string][] = [
    ['Bank', account.bankName],
    ['Kind', ACCOUNT_KIND_LABELS[account.kind]],
    ['Currency', account.currency],
    ['IBAN', account.iban ?? '—'],
    [
      'Import format',
      account.importFormat ? IMPORT_FORMAT_LABELS[account.importFormat] : 'None (manual)',
    ],
    ['Status', account.archivedAt ? `Archived on ${fmt.date(account.archivedAt)}` : 'Active'],
  ];

  return (
    <section
      aria-labelledby={DETAIL_HEADING_ID}
      className={`${CARD_CLASS} flex flex-col gap-6 p-5`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          {/* Focus lands here once a created Account's pane arrives; the name opens the Account. */}
          <h2 id={DETAIL_HEADING_ID} tabIndex={-1} className={SECTION_TITLE_CLASS}>
            <Link href={accountHref(account.id)} className="hover:underline">
              {account.name}
            </Link>
          </h2>
          {isOpen ? (
            <>
              <p className={HEADLINE_AMOUNT_CLASS}>{money(balance.balanceMinor)}</p>
              {balance.date !== today && (
                <p className="text-sm text-muted">Balance on {fmt.date(balance.date)}</p>
              )}
              <ChfValue balance={balance} fmt={fmt} />
            </>
          ) : (
            <>
              <p className={`${HEADLINE_AMOUNT_CLASS} text-muted`}>Not open yet</p>
              {balance.date !== today && (
                <p className="text-sm text-muted">On {fmt.date(balance.date)}</p>
              )}
              {account.openingDate && (
                <p className="text-sm text-muted tabular-nums">
                  Opens on {fmt.date(account.openingDate)} with {money(account.openingBalanceMinor)}
                </p>
              )}
            </>
          )}
          {balance.snapshotDate && (
            <p className="text-sm text-muted">
              Balance snapshot of {fmt.date(balance.snapshotDate)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* The recurring job here: an importing Account's file import, first on its Manage tab. */}
          {account.importFormat && !account.archivedAt && (
            <Link
              href={`${accountHref(account.id, { tab: 'manage' })}#import-file`}
              className={`touch-target ${SECONDARY_BUTTON_CLASS}`}
            >
              Import a file
            </Link>
          )}
          <Link href={accountHref(account.id)} className={`touch-target ${PRIMARY_BUTTON_CLASS}`}>
            Open Account →
          </Link>
        </div>
      </div>

      <AccountMismatchNotice
        mismatches={mismatches}
        currency={account.currency}
        today={today}
        fmt={fmt}
      />

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted">{label}</dt>
            <dd className={`truncate ${label === 'IBAN' ? 'font-mono' : 'font-medium'}`}>
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <table aria-label="Earlier balances" className="w-full text-sm">
        <thead className="text-xs text-muted">
          <tr>
            <th className="pb-1 text-left font-medium">Date</th>
            <th className="pb-1 text-right font-medium">Balance then</th>
            <th className="pb-1 text-right font-medium">
              Change to {balance.date === today ? 'today' : fmt.date(balance.date)}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {earlier.map(({ label, date, balance: then }) => {
            const wasOpen = then !== undefined && isOpenOn(then);
            return (
              <tr key={label}>
                <td className="py-1.5">
                  {label} <span className="text-muted">({fmt.date(date)})</span>
                </td>
                <td className="py-1.5 text-right tabular-nums">
                  {wasOpen ? (
                    money(then.balanceMinor)
                  ) : then ? (
                    <span className="whitespace-nowrap text-muted">Not open yet</span>
                  ) : (
                    <Dash />
                  )}
                </td>
                <td className="py-1.5 text-right tabular-nums">
                  {wasOpen && isOpen ? (
                    <Change
                      minor={balance.balanceMinor - then.balanceMinor}
                      currency={account.currency}
                      fmt={fmt}
                    />
                  ) : (
                    <Dash />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** A missing value: a muted dash, as everywhere in the app. */
function Dash() {
  return <span className="text-muted">—</span>;
}

function ChfValue({ balance, fmt }: { balance: AccountBalance; fmt: Formatter }) {
  if (!balance.chf) return <p className="text-sm text-muted">No FX rate</p>;
  if (balance.account.currency === BASE_CURRENCY) return null;
  const { amountMinor, rate } = balance.chf;
  return (
    <p className="text-sm text-muted tabular-nums">
      {fmt.amount(amountMinor, { currency: BASE_CURRENCY })} at {rate.rateToChf} (
      {fmt.date(rate.rateDate)})
    </p>
  );
}

/**
 * A change in the Account's Currency, signed as every amount on the page is written: the code, then
 * the number with its sign ("CHF +250.00", "CHF -250.00"). A change is coloured by its direction; a
 * balance never is, a loan's included (docs/design-system.md, "Signed amounts").
 */
function Change({ minor, currency, fmt }: { minor: number; currency: string; fmt: Formatter }) {
  if (minor === 0) return <span className="text-muted">±0</span>;
  const tone = minor > 0 ? 'text-positive' : 'text-negative';
  const number = fmt.amount(minor, { currency, hasCurrencyCode: false });
  return <span className={tone}>{`${currency} ${minor > 0 ? '+' : ''}${number}`}</span>;
}
