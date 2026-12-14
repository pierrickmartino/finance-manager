import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { getAccount, type Account } from '@/server/services/accounts';
import { listBalanceSnapshots } from '@/server/services/balance-snapshots';
import { NotFoundError } from '@/server/services/errors';
import { findMortgageOfTranche } from '@/server/services/mortgages';
import { mortgagePath } from '@/app/mortgages/view';
import { accountTabOf, ledgerPresetOf } from '@/lib/accounts/links';
import { SnapshotMismatches } from '../snapshot-mismatches';
import { AccountTabs } from './account-tabs';
import { LedgerTab } from './ledger-tab';
import { ManageTab } from './manage-tab';
import { PAGE_TITLE_CLASS } from '@/components/surface';

export const metadata: Metadata = { title: 'Account · Finance Manager' };

interface AccountPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function loadAccount(id: string): Promise<Account> {
  try {
    return await getAccount(await getServiceContext(), id);
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/**
 * An Account's page: its header and snapshot mismatch notice, then two tabs kept in the URL,
 * its Ledger (the default) and Manage.
 */
export default async function AccountPage({ params, searchParams }: AccountPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const tab = accountTabOf(query.tab);
  const preset = ledgerPresetOf(query.period);
  const account = await loadAccount(id);
  const ctx = await getServiceContext();
  const [snapshots, mortgage, fmt] = await Promise.all([
    listBalanceSnapshots(ctx, account.id),
    findMortgageOfTranche(ctx, account.id),
    getFormatter(),
  ]);
  const mismatches = snapshots.filter((check) => check.isMismatch);
  const historyHref = `/history?entityType=account&entityId=${encodeURIComponent(account.id)}`;

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href="/accounts" className="text-sm text-muted hover:underline">
          ← Accounts
        </Link>
        <h1 className={PAGE_TITLE_CLASS}>{account.name}</h1>
        <p className="text-sm text-ink-soft">
          {account.bankName} · Balance{' '}
          <span className="tabular-nums">
            {fmt.amount(account.balanceMinor, { currency: account.currency })}
          </span>
          {account.balanceSnapshotDate && (
            <> (Balance snapshot of {fmt.date(account.balanceSnapshotDate)})</>
          )}
          {account.archivedAt && <> · Archived on {fmt.date(account.archivedAt)}</>}
        </p>
        {mortgage && (
          <p className="text-sm text-ink-soft">
            Holds Tranches of{' '}
            <Link href={mortgagePath(mortgage.id)} className="underline hover:no-underline">
              {mortgage.name}
            </Link>
          </p>
        )}
        <Link href={historyHref} className="text-sm underline">
          History of this Account
        </Link>
      </div>

      <SnapshotMismatches mismatches={mismatches} accounts={[account]} fmt={fmt} />

      <AccountTabs accountId={account.id} tab={tab} period={preset} />

      {tab === 'ledger' ? (
        <LedgerTab
          account={account}
          preset={preset}
          selected={typeof query.selected === 'string' ? query.selected.trim() : ''}
          fmt={fmt}
        />
      ) : (
        <ManageTab account={account} snapshots={snapshots} fmt={fmt} />
      )}
    </section>
  );
}
