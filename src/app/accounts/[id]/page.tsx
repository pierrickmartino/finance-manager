import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { getAccount } from '@/server/services/accounts';
import { checkCompleteness } from '@/server/services/completeness';
import { swissToday } from '@/lib/dates';
import { listBalanceSnapshots } from '@/server/services/balance-snapshots';
import { NotFoundError } from '@/server/services/errors';
import { findMortgageOfTranche } from '@/server/services/mortgages';
import { mortgagePath } from '@/app/mortgages/view';
import { accountTabOf, ledgerPresetOf } from '@/lib/accounts/links';
import { SnapshotMismatches } from '../snapshot-mismatches';
import { AccountTabs } from './account-tabs';
import { CompletenessNotice } from './completeness-notice';
import { LedgerTab } from './ledger-tab';
import { ManageTab } from './manage-tab';
import { AddDrawers } from './add-drawers';
import { AddButton } from '@/components/add-button';
import { HEADLINE_AMOUNT_CLASS, PAGE_TITLE_CLASS } from '@/components/surface';
import { TitleRow } from '@/components/title-row';
import { NAV_BACK, NavTransition } from '@/components/nav-transition';

export const metadata: Metadata = { title: 'Account · Finance Manager' };

interface AccountPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** What `read` returns, or the 404 page once the Account is gone. */
async function orNotFound<T>(read: Promise<T>): Promise<T> {
  try {
    return await read;
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/**
 * An Account's page: its name over its balance, the notices of what its Completeness check found,
 * then two tabs kept in the URL, its Ledger (the default) and Manage, with its History beside them.
 * Its Add button adds a Manual transaction or a Balance snapshot to it, in the Add drawer
 * (`?add=manual-transaction`, `?add=balance-snapshot`, ADR-0046).
 */
export default async function AccountPage({ params, searchParams }: AccountPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const tab = accountTabOf(query.tab);
  const preset = ledgerPresetOf(query.period);
  const ctx = await getServiceContext();
  // All read at once, keyed by the id: a missing Account turns into the 404 page.
  const [account, snapshots, mortgage, fmt, completeness] = await orNotFound(
    Promise.all([
      getAccount(ctx, id),
      listBalanceSnapshots(ctx, id),
      findMortgageOfTranche(ctx, id),
      getFormatter(),
      checkCompleteness(ctx, { today: swissToday() }),
    ]),
  );
  const mismatches = snapshots.filter((check) => check.isMismatch);
  const historyHref = `/history?entityType=account&entityId=${encodeURIComponent(account.id)}`;

  return (
    <NavTransition>
      <section className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <Link
            transitionTypes={NAV_BACK}
            href="/accounts"
            className="text-sm text-muted hover:underline"
          >
            ← Accounts
          </Link>
          <TitleRow
            aside={
              <AddButton
                choices={[
                  { kind: 'manual-transaction', item: 'Manual transaction' },
                  { kind: 'balance-snapshot', item: 'Balance snapshot' },
                ]}
              />
            }
          >
            <h1 className={PAGE_TITLE_CLASS}>{account.name}</h1>
          </TitleRow>
          <p className="mt-1">
            <span className="sr-only">Balance </span>
            <span className={HEADLINE_AMOUNT_CLASS}>
              {fmt.amount(account.balanceMinor, { currency: account.currency })}
            </span>
          </p>
          <p className="text-sm text-muted">
            {account.bankName}
            {account.balanceSnapshotDate && (
              <> · per the Balance snapshot of {fmt.date(account.balanceSnapshotDate)}</>
            )}
            {account.archivedAt && <> · Archived on {fmt.date(account.archivedAt)}</>}
            {mortgage && (
              <>
                {' '}
                · Holds Tranches of{' '}
                <Link href={mortgagePath(mortgage.id)} className="underline hover:no-underline">
                  {mortgage.name}
                </Link>
              </>
            )}
          </p>
        </div>

        <SnapshotMismatches mismatches={mismatches} accounts={[account]} fmt={fmt} />
        <CompletenessNotice
          accountId={account.id}
          entry={completeness.find((entry) => entry.account.id === account.id)}
          fmt={fmt}
        />

        <AccountTabs
          accountId={account.id}
          tab={tab}
          period={preset}
          aside={
            <Link
              href={historyHref}
              aria-label="History of this Account"
              className="text-ink-soft hover:text-ink hover:underline"
            >
              History
            </Link>
          }
        />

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
        <AddDrawers account={account} today={swissToday()} />
      </section>
    </NavTransition>
  );
}
