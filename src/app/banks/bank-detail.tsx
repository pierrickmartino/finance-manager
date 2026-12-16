import { BASE_CURRENCY } from '@/server/services/fx/constants';
import Link from 'next/link';
import { Logo } from '@/components/logo';
import { logoUrl } from '@/lib/website';
import {
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
import type { AccountBalance } from '@/server/services/accounts/balances';
import { ACCOUNT_KIND_LABELS } from '@/server/services/accounts/input';
import { addHref } from '@/lib/add-param';
import { accountsHref } from '../accounts/view';
import { BankWebsiteForm } from './bank-website-form';
import type { BankSummary } from './view';

interface BankDetailProps {
  summary: BankSummary<AccountBalance>;
  fmt: Formatter;
}

/** The detail pane: the Bank's CHF total, its per-Currency totals and its Accounts. */
export function BankDetail({ summary, fmt }: BankDetailProps) {
  const { bank, accounts, chfMinor, missingRates, byCurrency } = summary;
  return (
    <article aria-label={bank.name} className={`${CARD_CLASS} flex flex-col gap-5 p-5`}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Logo name={bank.name} logoUrl={logoUrl(bank.website)} />
          <h2 className={SECTION_TITLE_CLASS}>{bank.name}</h2>
        </div>
        <div className="text-right">
          <p className={HEADLINE_AMOUNT_CLASS}>
            {fmt.amount(chfMinor, { currency: BASE_CURRENCY })}
          </p>
          {missingRates > 0 && (
            <p className="text-xs text-warning">
              {missingRates} Account{missingRates === 1 ? '' : 's'} without an FX rate left out
            </p>
          )}
        </div>
      </header>

      {byCurrency.length > 0 && (
        <dl aria-label="Totals by Currency" className="flex flex-wrap gap-3">
          {byCurrency.map(({ currency, amountMinor }) => (
            <div key={currency} className="rounded-lg border border-rule px-3 py-2">
              <dt className="text-xs text-muted">In {currency}</dt>
              <dd className="font-medium tabular-nums">{fmt.amount(amountMinor, { currency })}</dd>
            </div>
          ))}
        </dl>
      )}

      <BankWebsiteForm key={bank.website ?? ''} bankId={bank.id} website={bank.website} />

      {accounts.length === 0 ? (
        <p className="text-sm text-muted">No Accounts at this Bank yet.</p>
      ) : (
        <AccountTable accounts={accounts} fmt={fmt} />
      )}

      <footer className="border-t border-rule pt-4 text-sm">
        <Link href={addHref('/accounts', '', 'account')} className="underline">
          Add an Account
        </Link>
      </footer>
    </article>
  );
}

function AccountTable({ accounts, fmt }: { accounts: AccountBalance[]; fmt: Formatter }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className={`text-left ${GROUP_LABEL_CLASS}`}>
          <tr>
            <th className="py-1 pr-4 font-medium">Account</th>
            <th className="py-1 pr-4 font-medium">Kind</th>
            <th className="py-1 pr-4 font-medium">IBAN</th>
            <th className="py-1 text-right font-medium">Balance</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {accounts.map(({ account, balanceMinor }) => (
            <tr key={account.id} className={account.archivedAt ? 'text-muted' : ''}>
              <td className="py-2 pr-4">
                <Link href={accountsHref({ account: account.id })} className="underline">
                  {account.name}
                </Link>
                {account.archivedAt && <span className="ml-1 text-xs">(archived)</span>}
              </td>
              <td className="py-2 pr-4">{ACCOUNT_KIND_LABELS[account.kind]}</td>
              <td className="py-2 pr-4 font-mono text-xs">{account.iban ?? '—'}</td>
              <td className="py-2 text-right tabular-nums">
                {fmt.amount(balanceMinor, { currency: account.currency })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
