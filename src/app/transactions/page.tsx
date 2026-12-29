import { OpeningPageLink } from '@/components/opening-page-link';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import type { Metadata } from 'next';
import Link from 'next/link';
import { FieldError } from '@/components/form';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { listAccounts } from '@/server/services/accounts';
import { listCategoryGroups } from '@/server/services/categories';
import { listPayees } from '@/server/services/payees';
import { listTags } from '@/server/services/tags';
import { ServiceError } from '@/server/services/errors';
import {
  listTransactions,
  type TransactionPage,
  type TransactionQuery,
} from '@/server/services/transactions';
import { bulkFilterOf, readTransactionSearch, transactionsHref } from './search';
import { transactionsDetailList } from './[id]/detail-list';
import { loadTransactionView } from './[id]/transaction-view';
import { emptyState, type WithoutDates } from './empty-state';
import { TransactionDrawerPanel } from './transaction-drawer-panel';
import { isAccountNameShown } from './transaction-display';
import { TransactionList } from './transaction-list';
import { TransactionToolbar } from './transaction-toolbar';
import { totalsLabel } from './totals';
import { TEXT_LINK_CLASS } from '@/components/surface';
import { AddButton } from '@/components/add-button';
import { swissToday } from '@/lib/dates';
import { ManualTransactionDrawer } from '../accounts/[id]/add-drawers';

export const metadata: Metadata = { title: 'Transactions · Finance Manager' };

interface TransactionsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function loadPage(
  query: TransactionQuery,
): Promise<{ page: TransactionPage | null; error: string | null }> {
  try {
    return { page: await listTransactions(await getServiceContext(), query), error: null };
  } catch (error: unknown) {
    if (error instanceof ServiceError) return { page: null, error: error.message };
    throw error;
  }
}

/**
 * For an empty list filtered by dates: how many the search matches without them, and the
 * latest's date, so the empty state can say the dates are why. Null otherwise.
 */
async function loadWithoutDates(
  query: TransactionQuery,
  page: TransactionPage | null,
): Promise<WithoutDates | null> {
  if (!page || page.transactions.length > 0 || (!query.from && !query.to)) return null;
  const { total, transactions } = await listTransactions(await getServiceContext(), {
    ...query,
    from: undefined,
    to: undefined,
    page: 1,
    pageSize: 1,
  });
  return { total, latest: transactions[0]?.bookingDate ?? null };
}

/**
 * The search toolbar over the matching Transactions. A row opens its Transaction in the
 * Transaction drawer over the list (`?selected=`, ADR-0024), so reviewing and classifying many
 * Transactions never leaves the page. The drawer loads the Transaction by its id, so one that a
 * save takes out of the list, or that is on another page, stays open. Its Add button adds a
 * Manual transaction on an Account chosen in the Add drawer (`?add=manual-transaction`, ADR-0046).
 */
export default async function TransactionsPage({ searchParams }: TransactionsPageProps) {
  const [fmt, params, ctx] = await Promise.all([getFormatter(), searchParams, getServiceContext()]);
  const search = readTransactionSearch(params, fmt.settings.numberFormat);
  const [{ page, error: queryError }, accounts, groups, payees, tags, opened] = await Promise.all([
    loadPage(search.query),
    listAccounts(ctx),
    listCategoryGroups(ctx),
    listPayees(ctx),
    listTags(ctx),
    search.selected
      ? loadTransactionView(ctx, search.selected, transactionsDetailList(search))
      : null,
  ]);
  const empty =
    page && page.transactions.length === 0
      ? emptyState({
          values: search.values,
          total: page.total,
          page: page.page,
          formatDate: (iso) => fmt.date(iso),
          withoutDates: await loadWithoutDates(search.query, page),
        })
      : null;

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        back={<OpeningPageLink params={params} />}
        title="Transactions"
        primary={
          <AddButton choices={[{ kind: 'manual-transaction', item: 'Manual transaction' }]} />
        }
      />
      <TransactionToolbar
        values={search.values}
        amountErrors={search.amountErrors}
        lists={{ accounts, groups, payees, tags }}
        fmt={fmt}
      />
      <div className="flex min-w-0 flex-col gap-3">
        {/* An unreadable amount is told on its field, in the open "More filters" panel. */}
        {queryError && <FieldError message={queryError} />}
        {/* One live region whatever the outcome, so a new search's result is announced. */}
        <div role="status" className="flex flex-wrap items-baseline gap-x-3 text-sm empty:hidden">
          {page && !empty && (
            <p className="text-ink-soft">
              <span>
                {page.total} Transaction{page.total === 1 ? '' : 's'}
              </span>
              {/* What they add up to, every page of them, beside how many: figures first. */}
              {page.totals.length > 0 && (
                <>
                  {' · '}
                  <span className="font-medium text-ink tabular-nums">
                    {totalsLabel(page.totals, (minor, currency) => fmt.amount(minor, { currency }))}
                  </span>
                </>
              )}
            </p>
          )}
          {empty && (
            <>
              <p className="text-ink-soft">{empty.message}</p>
              {empty.action && (
                <Link href={empty.action.href} className={`font-medium ${TEXT_LINK_CLASS}`}>
                  {empty.action.label}
                </Link>
              )}
            </>
          )}
        </div>
        {page && page.transactions.length > 0 && (
          <TransactionList
            // A new page or filter mounts a new list, so the selection clears.
            key={transactionsHref(search.values, page.page)}
            transactions={page.transactions}
            values={search.values}
            page={page.page}
            total={page.total}
            totals={page.totals}
            filter={bulkFilterOf(search.query)}
            openId={opened?.transaction.id ?? null}
            lists={{ groups, payeeNames: payees.map((payee) => payee.name), tags }}
            isAccountShown={isAccountNameShown({
              accountCount: accounts.length,
              accountFilter: search.values.accountId,
            })}
          >
            <Pagination
              page={page.page}
              pageCount={page.pageCount}
              hrefOf={(number) => transactionsHref(search.values, number)}
            />
          </TransactionList>
        )}
      </div>
      {opened && (
        <TransactionDrawerPanel
          view={opened}
          fmt={fmt}
          values={search.values}
          page={page?.page ?? search.page}
        />
      )}
      <ManualTransactionDrawer
        accounts={accounts
          .filter((account) => account.archivedAt === null)
          .map(({ id, name, currency }) => ({ id, name, currency }))}
        today={swissToday()}
      />
    </section>
  );
}
