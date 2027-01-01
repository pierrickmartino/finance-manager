import { LedgerPeriodControl } from './ledger-period-control';
import { periodDates, presetDates } from '@/lib/analytics/period';
import { PeriodPendingProvider } from '@/app/analytics/period-pending';
import { PeriodDates } from '@/components/period-dates';
import { openingPageLink } from '@/components/opening-page-link';
import { InnerLink } from '@/components/inner-link';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { namedMetadata } from '@/server/page-metadata';
import { getAccount } from '@/server/services/accounts';
import { readLedger } from '@/server/services/accounts/ledger';
import { latestTransactionDate } from '@/server/services/accounts/latest-transaction';
import { checkCompleteness } from '@/server/services/completeness';
import { swissToday } from '@/lib/dates';
import { listBanks } from '@/server/services/banks';
import { listHolders } from '@/server/services/pension';
import { listBalanceSnapshots } from '@/server/services/balance-snapshots';
import { NotFoundError } from '@/server/services/errors';
import { findMortgageOfTranche } from '@/server/services/mortgages';
import { mortgagePath } from '@/app/mortgages/view';
import { openingPageOf } from '@/lib/reporting/drill-origin';
import { accountTabOf, ledgerPresetOf, manageSectionHref } from '@/lib/accounts/links';
import { EditAccountForm } from '../account-form';
import { ArchiveAccountButton } from './archive-account-button';
import { AccountTabs } from './account-tabs';
import { CompletenessNotice } from './completeness-notice';
import { LedgerTab } from './ledger-tab';
import { ManageTab } from './manage-tab';
import { MismatchNotice } from './mismatch-notice';
import { AddDrawers } from './add-drawers';
import { EditButton } from '@/components/edit-button';
import { EditDrawer } from '@/components/edit-drawer';
import { AddButton } from '@/components/add-button';
import {
  FIGURE_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_LINK_CLASS,
  GO_LINK_CLASS,
} from '@/components/surface';
import { NavTransition } from '@/components/nav-transition';

interface AccountPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** The tab names the Account, so several open side by side can be told apart. */
export async function generateMetadata({ params }: AccountPageProps): Promise<Metadata> {
  const { id } = await params;
  return namedMetadata(async () => (await getAccount(await getServiceContext(), id)).name);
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
 * An Account's page: its name over how far its data goes, then two tabs kept in the URL, its Ledger
 * (the default), read as tiles (ADR-0050), and Manage, with its History beside them. The tabs stand
 * straight under the header on both, so neither moves as the other opens. Under them, the balance
 * wherever no tile says it, the mismatch notice, which the Statement balances tile holds otherwise,
 * and the notice of what the Completeness check found.
 * Its Add button adds a Manual transaction or a Balance snapshot to it, in the Add drawer
 * (`?add=manual-transaction`, `?add=balance-snapshot`, ADR-0046); beside it, an Account with an
 * Import format links to its Import form. Edit opens its settings and Archive in the Edit drawer
 * (`?edit=account`, ADR-0058), from either tab.
 */
export default async function AccountPage({ params, searchParams }: AccountPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const tab = accountTabOf(query.tab);
  const preset = ledgerPresetOf(query.period);
  const ctx = await getServiceContext();
  const today = swissToday();
  // All read at once, keyed by the id: a missing Account turns into the 404 page.
  const [account, snapshots, mortgage, fmt, completeness, latestDate, banks, holders] =
    await orNotFound(
      Promise.all([
        getAccount(ctx, id),
        listBalanceSnapshots(ctx, id),
        findMortgageOfTranche(ctx, id),
        getFormatter(),
        checkCompleteness(ctx, { today }),
        latestTransactionDate(ctx, id),
        listBanks(ctx),
        listHolders(ctx),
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
            back={openingPageLink(query)}
            title={account.name}
            context={
              <>
                {hasTiles && (
                  <PeriodDates
                    dates={periodDates(ledger.period, fmt.date)}
                    // "All" starts where this Account's data does, which only its own page reads.
                    presetDates={{ ...presetDates(today, null, fmt.date), 'all-time': undefined }}
                  />
                )}
                <p>
                  {/* The one place that names the Currency its lists stand bare in. */}
                  {account.bankName} · {account.currency}
                  {account.balanceSnapshotDate && (
                    <> · per the Balance snapshot of {fmt.date(account.balanceSnapshotDate)}</>
                  )}
                  {latestDate && <> · latest Transaction {fmt.date(latestDate)}</>}
                  {account.isDormant && !account.archivedAt && <> · Dormant</>}
                  {account.archivedAt && <> · Archived on {fmt.date(account.archivedAt)}</>}
                  {mortgage && (
                    <>
                      {' '}
                      · Holds Tranches of{' '}
                      <Link href={mortgagePath(mortgage.id)} className={TEXT_LINK_CLASS}>
                        {mortgage.name}
                      </Link>
                    </>
                  )}
                </p>
              </>
            }
            secondary={
              <>
                {canImport && (
                  // No room for it on a phone, where Manage opens on the Import form.
                  <InnerLink
                    href={manageSectionHref(account.id, 'import-file')}
                    className={`max-sm:hidden ${SECONDARY_BUTTON_CLASS}`}
                  >
                    Import a file
                  </InnerLink>
                )}
                <EditButton kind="account" isInHeader label={`Edit ${account.name}`}>
                  Edit
                </EditButton>
              </>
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
          <AccountTabs
            accountId={account.id}
            tab={tab}
            period={preset}
            aside={
              <Link
                href={historyHref}
                aria-label="History of this Account"
                className={GO_LINK_CLASS}
              >
                History
              </Link>
            }
          />

          {!hasTiles && (
            <p className="flex flex-col gap-1">
              <span className={FIGURE_LABEL_CLASS}>Balance</span>{' '}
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

          {ledger ? (
            <LedgerTab
              account={account}
              ledger={ledger}
              snapshots={snapshots}
              selected={typeof query.selected === 'string' ? query.selected.trim() : ''}
              origin={openingPageOf(query) ?? undefined}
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
          <EditDrawer
            kind="account"
            title="Edit Account"
            deletion={!account.archivedAt && <ArchiveAccountButton accountId={account.id} />}
          >
            <EditAccountForm banks={banks} holders={holders} account={account} />
          </EditDrawer>
        </section>
      </PeriodPendingProvider>
    </NavTransition>
  );
}
