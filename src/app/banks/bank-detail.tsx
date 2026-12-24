'use client';

import { TotalAmount } from '@/components/total-amount';
import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import { SECTION_TITLE_CLASS, SMALL_BUTTON_CLASS, ROW_LINK_CLASS } from '@/components/surface';
import { ACCOUNT_KIND_LABELS } from '@/lib/accounts/kinds';
import { accountHref, addAccountHref } from '@/lib/accounts/links';
import { BASE_CURRENCY } from '@/lib/currency';
import type { AccountBalance } from '@/server/services/accounts/balances';
import { BankWebsiteForm } from './bank-website-form';
import { blockClass } from './block-class';
import type { SkylineBlock } from './skyline';
import type { BankSummary } from './view';

interface BankDetailProps {
  summary: BankSummary<AccountBalance>;
  /** The Bank's blocks in the skyline, which its Accounts' swatches repeat. */
  blocks: readonly SkylineBlock[];
  pointedAccount: string | null;
  onPointAccount: (accountId: string | null) => void;
}

/** The open Bank: its per-Currency totals, its Accounts and its website. */
export function BankDetail({ summary, blocks, pointedAccount, onPointAccount }: BankDetailProps) {
  const fmt = useFormatter();
  const { bank, accounts, byCurrency } = summary;
  const hasForeign = byCurrency.some(({ currency }) => currency !== BASE_CURRENCY);
  return (
    <article aria-label={bank.name} className="flex flex-col gap-4">
      <h2 className={SECTION_TITLE_CLASS}>{bank.name}</h2>
      {hasForeign && (
        <dl aria-label="Totals by Currency" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {byCurrency.map(({ currency, amountMinor }) => (
            <div key={currency}>
              <dt className="text-xs text-muted">In {currency}</dt>
              <dd className="font-medium tabular-nums">
                <TotalAmount minor={amountMinor} currency={currency} fmt={fmt} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {accounts.length === 0 ? (
        <p className="text-sm text-muted">No Accounts at this Bank yet.</p>
      ) : (
        <ul aria-label="Accounts" className="divide-y divide-rule text-sm">
          {accounts.map((row) => (
            <AccountRow
              key={row.account.id}
              row={row}
              block={blocks.find(({ accountId }) => accountId === row.account.id)}
              isPointed={pointedAccount === row.account.id}
              onPoint={onPointAccount}
            />
          ))}
        </ul>
      )}
      <Link href={addAccountHref()} className={`self-start ${SMALL_BUTTON_CLASS}`}>
        Add Account
      </Link>
      <div className="border-t border-rule pt-4">
        <BankWebsiteForm key={bank.website ?? ''} bankId={bank.id} website={bank.website} />
      </div>
    </article>
  );
}

interface AccountRowProps {
  row: AccountBalance;
  /** Its block; none when it isn't drawn. */
  block: SkylineBlock | undefined;
  isPointed: boolean;
  onPoint: (accountId: string | null) => void;
}

/** An Account: its block's swatch, name, kind and IBAN, and its balance, in CHF too if foreign. */
function AccountRow({ row, block, isPointed, onPoint }: AccountRowProps) {
  const fmt = useFormatter();
  const { account, balanceMinor, chf } = row;
  const pointed = block ? account.id : null;
  return (
    <li
      onPointerEnter={() => onPoint(pointed)}
      onPointerLeave={() => onPoint(null)}
      className={`flex items-start justify-between gap-3 px-2 py-2 ${isPointed ? 'bg-sunken' : ''} ${account.archivedAt ? 'text-muted' : ''}`}
    >
      <span className="flex min-w-0 items-start gap-2">
        <span
          aria-hidden
          className={`mt-1 size-3 shrink-0 rounded-sm ${block ? blockClass(block) : ''}`}
        />
        <span className="min-w-0">
          <Link
            href={accountHref(account.id)}
            onFocus={() => onPoint(pointed)}
            onBlur={() => onPoint(null)}
            className={ROW_LINK_CLASS}
          >
            {account.name}
          </Link>
          {account.archivedAt && <span className="ml-1 text-xs">(archived)</span>}
          <span className="block text-xs text-muted">
            {ACCOUNT_KIND_LABELS[account.kind]}
            {account.iban && (
              <>
                {' · '}
                <span className="font-mono break-all">{account.iban}</span>
              </>
            )}
          </span>
        </span>
      </span>
      <span className="shrink-0 text-right tabular-nums">
        {fmt.amount(balanceMinor, { currency: account.currency })}
        {account.currency !== BASE_CURRENCY && (
          <span className="block text-xs text-muted">
            {chf ? fmt.amount(chf.amountMinor, { currency: BASE_CURRENCY }) : 'No FX rate'}
          </span>
        )}
      </span>
    </li>
  );
}
