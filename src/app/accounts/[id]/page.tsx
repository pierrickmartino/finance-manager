import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { getAccount } from '@/server/services/accounts';
import { latestTransactionDate } from '@/server/services/accounts/latest-transaction';
import { checkCompleteness } from '@/server/services/completeness';
import { swissToday } from '@/lib/dates';
import { listBalanceSnapshots } from '@/server/services/balance-snapshots';
import { NotFoundError } from '@/server/services/errors';
import { findMortgageOfTranche } from '@/server/services/mortgages';
import { mortgagePath } from '@/app/mortgages/view';
import { accountTabOf, ledgerPresetOf } from '@/lib/accounts/links';
import { AccountTabs } from './account-tabs';
import { CompletenessNotice } from './completeness-notice';
import { manageSectionHref } from './ledger-cells';
import { LedgerTab } from './ledger-tab';
import { ManageTab } from './manage-tab';
import { MismatchNotice } from './mismatch-notice';
import { AddDrawers } from './add-drawers';
import { AddButton } from '@/components/add-button';
import {
  HEADLINE_AMOUNT_CLASS,
  PAGE_TITLE_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@/components/surface';
import { TitleRow } from '@/components/title-row';
import { NAV_BACK, NavTransition } from '@/components/nav-transition';
import { PrototypeSwitcher } from '@/components/prototype-switcher';
import { readLedger } from '@/server/services/accounts/ledger';
import { PrototypeVariant } from './prototype';
import { VARIANTS, variantOf } from './prototype/model';

interface AccountPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** The tab names the Account, so several open side by side can be told apart. */
export async function generateMetadata({ params }: AccountPageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const account = await getAccount(await getServiceContext(), id);
    return { title: `${account.name} · Finance Manager` };
  } catch (error: unknown) {
    if (error instanceof NotFoundError) return { title: 'Not found · Finance Manager' };
    throw error;
  }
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
 * An Account's page: its name over its balance and how far its data goes, the notices of what its Completeness check found,
 * then two tabs kept in the URL, its Ledger (the default) and Manage, with its History beside them.
 * Its Add button adds a Manual transaction or a Balance snapshot to it, in the Add drawer
 * (`?add=manual-transaction`, `?add=balance-snapshot`, ADR-0046); beside it, an Account with an
 * Import format links to its Import form.
 */
export default async function AccountPage({ params, searchParams }: AccountPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const tab = accountTabOf(query.tab);
  const preset = ledgerPresetOf(query.period);
  const ctx = await getServiceContext();
  const today = swissToday();
  // All read at once, keyed by the id: a missing Account turns into the 404 page.
  const [account, snapshots, mortgage, fmt, completeness, latestDate] = await orNotFound(
    Promise.all([
      getAccount(ctx, id),
      listBalanceSnapshots(ctx, id),
      findMortgageOfTranche(ctx, id),
      getFormatter(),
      checkCompleteness(ctx, { today }),
      latestTransactionDate(ctx, id),
    ]),
  );
  const canImport = account.importFormat !== null && account.archivedAt === null;

  // PROTOTYPE: `?variant=A|B|C` draws the Ledger tab another way (./prototype); never in production.
  const variant = tab === 'ledger' ? variantOf(query.variant) : null;
  const variantLedger = variant && (await readLedger(ctx, { accountId: id, preset }));
  const switcher = <PrototypeSwitcher variants={VARIANTS} current={variant ?? ''} />;
  if (variant && variantLedger && variantLedger.mode !== 'empty') {
    return (
      <NavTransition>
        <section>
          <PrototypeVariant
            variant={variant}
            ledger={variantLedger}
            notices={
              <>
                <MismatchNotice account={account} snapshots={snapshots} fmt={fmt} />
                <CompletenessNotice
                  accountId={account.id}
                  entry={completeness.find((entry) => entry.account.id === account.id)}
                  fmt={fmt}
                />
              </>
            }
          />
          <AddDrawers account={account} today={today} />
          {switcher}
        </section>
      </NavTransition>
    );
  }

  const historyHref = `/history?entityType=account&entityId=${encodeURIComponent(account.id)}`;

  return (
    <NavTransition>
      <section className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <Link
            transitionTypes={NAV_BACK}
            href="/accounts"
            className="touch-target self-start text-sm text-muted hover:underline"
          >
            ← Accounts
          </Link>
          <TitleRow
            aside={
              <div className="flex items-center gap-2">
                {canImport && (
                  <Link
                    href={manageSectionHref(account.id, 'import-file')}
                    className={`touch-target ${SECONDARY_BUTTON_CLASS}`}
                  >
                    Import a file
                  </Link>
                )}
                <AddButton
                  choices={[
                    { kind: 'manual-transaction', item: 'Manual transaction' },
                    { kind: 'balance-snapshot', item: 'Balance snapshot' },
                  ]}
                />
              </div>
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
            {latestDate && <> · latest Transaction {fmt.date(latestDate)}</>}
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

        <MismatchNotice account={account} snapshots={snapshots} fmt={fmt} />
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
              className="touch-target text-ink-soft hover:text-ink hover:underline"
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
          <ManageTab
            account={account}
            snapshots={snapshots}
            showsAllManual={query.manual === 'all'}
            period={preset}
            fmt={fmt}
          />
        )}
        <AddDrawers account={account} today={today} />
        {switcher}
      </section>
    </NavTransition>
  );
}
