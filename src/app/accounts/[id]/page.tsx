import { LedgerPeriodControl } from './ledger-period-control';
import { periodDates, presetDates } from '@/lib/analytics/period';
import { PeriodPendingProvider } from '@/app/analytics/period-pending';
import { PeriodDates } from '@/components/period-dates';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { getAccount } from '@/server/services/accounts';
import { readLedger } from '@/server/services/accounts/ledger';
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
import { HEADLINE_AMOUNT_CLASS, SECONDARY_BUTTON_CLASS } from '@/components/surface';
import { NavTransition } from '@/components/nav-transition';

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
 * An Account's page: its name over how far its data goes, the notice of what its Completeness check
 * found, then two tabs kept in the URL, its Ledger (the default), read as tiles (ADR-0050), and
 * Manage, with its History beside them. The balance heads the page wherever no tile says it, and so
 * does the mismatch notice, which the Statement balances tile holds otherwise.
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
  const ledger = tab === 'ledger' ? await readLedger(ctx, { accountId: id, preset, today }) : null;
  const hasTiles = ledger !== null && ledger.mode !== 'empty';
  const canImport = account.importFormat !== null && account.archivedAt === null;
  const historyHref = `/history?entityType=account&entityId=${encodeURIComponent(account.id)}`;

  return (
    <NavTransition>
      <PeriodPendingProvider>
        <section className="flex flex-col gap-6">
          <PageHeader
            title={account.name}
            context={
              <>
                {hasTiles && (
                  <PeriodDates
                    dates={periodDates(ledger.period)}
                    // "All" starts where this Account's data does, which only its own page reads.
                    presetDates={{ ...presetDates(today), 'all-time': undefined }}
                  />
                )}
                <p>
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
                      <Link
                        href={mortgagePath(mortgage.id)}
                        className="underline hover:no-underline"
                      >
                        {mortgage.name}
                      </Link>
                    </>
                  )}
                </p>
              </>
            }
            secondary={
              canImport && (
                <Link
                  href={manageSectionHref(account.id, 'import-file')}
                  className={`touch-target ${SECONDARY_BUTTON_CLASS}`}
                >
                  Import a file
                </Link>
              )
            }
            period={
              hasTiles && (
                <LedgerPeriodControl
                  key={ledger.preset}
                  accountId={account.id}
                  preset={ledger.preset}
                  presets={ledger.presets}
                  today={ledger.period.to}
                />
              )
            }
            primary={
              <AddButton
                choices={[
                  { kind: 'manual-transaction', item: 'Manual transaction' },
                  { kind: 'balance-snapshot', item: 'Balance snapshot' },
                ]}
              />
            }
          />
          {!hasTiles && (
            <p>
              <span className="sr-only">Balance </span>
              <span className={HEADLINE_AMOUNT_CLASS}>
                {fmt.amount(account.balanceMinor, { currency: account.currency })}
              </span>
            </p>
          )}

          {/* A Ledger of Balance snapshots alone has no Statement balances tile. */}
          {ledger?.mode !== 'transactions' && (
            <MismatchNotice account={account} snapshots={snapshots} fmt={fmt} />
          )}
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

          {ledger ? (
            <LedgerTab
              account={account}
              ledger={ledger}
              snapshots={snapshots}
              selected={typeof query.selected === 'string' ? query.selected.trim() : ''}
              tile={typeof query.tile === 'string' ? query.tile : ''}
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
        </section>
      </PeriodPendingProvider>
    </NavTransition>
  );
}
