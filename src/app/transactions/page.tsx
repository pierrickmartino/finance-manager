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
import { bulkFilterOf, readTransactionSearch, transactionsHref, type SearchValues } from './search';
import { transactionsDetailList } from './[id]/detail-list';
import { loadTransactionView } from './[id]/transaction-view';
import { TransactionDrawerPanel } from './transaction-drawer-panel';
import { isAccountNameShown } from './transaction-display';
import { TransactionList } from './transaction-list';
import { TransactionToolbar } from './transaction-toolbar';
import { pageNumbers } from './toolbar';
import { GHOST_BUTTON_CLASS, PAGE_TITLE_CLASS } from '@/components/surface';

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
 * The search toolbar over the matching Transactions. A row opens its Transaction in the
 * Transaction drawer over the list (`?selected=`, ADR-0024), so reviewing and classifying many
 * Transactions never leaves the page. The drawer loads the Transaction by its id, so one that a
 * save takes out of the list, or that is on another page, stays open.
 */
export default async function TransactionsPage({ searchParams }: TransactionsPageProps) {
  const fmt = await getFormatter();
  const search = readTransactionSearch(await searchParams, fmt.settings.numberFormat);
  const ctx = await getServiceContext();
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

  return (
    <section className="flex flex-col gap-6">
      <h1 className={PAGE_TITLE_CLASS}>Transactions</h1>
      <TransactionToolbar
        values={search.values}
        amountErrors={search.amountErrors}
        lists={{ accounts, groups, payees, tags }}
        fmt={fmt}
      />
      <div className="flex min-w-0 flex-col gap-3">
        {/* An unreadable amount is told on its field, in the open "More filters" panel. */}
        {queryError && <FieldError message={queryError} />}
        {/* One live region whatever the outcome, so a new search's count is announced. */}
        <p
          role="status"
          className={`text-sm empty:hidden ${page?.transactions.length === 0 ? 'text-muted' : 'text-ink-soft'}`}
        >
          {page && resultLine(page)}
        </p>
        {page && page.transactions.length > 0 && (
          <TransactionList
            // A new page or filter mounts a new list, so the selection clears.
            key={transactionsHref(search.values, page.page)}
            transactions={page.transactions}
            values={search.values}
            page={page.page}
            total={page.total}
            filter={bulkFilterOf(search.query)}
            openId={opened?.transaction.id ?? null}
            lists={{ groups, payeeNames: payees.map((payee) => payee.name), tags }}
            isAccountShown={isAccountNameShown({
              accountCount: accounts.length,
              accountFilter: search.values.accountId,
            })}
          >
            <Pagination values={search.values} page={page} />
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
    </section>
  );
}

/** "29 Transactions", or that none match (on this page). */
function resultLine({ transactions, total }: TransactionPage): string {
  if (transactions.length === 0) return 'No Transactions match.';
  return `${total} Transaction${total === 1 ? '' : 's'}`;
}

interface PaginationProps {
  values: SearchValues;
  page: TransactionPage;
}

/** Numbered pages, with Previous and Next as arrows either side, under the list. */
function Pagination({ values, page }: PaginationProps) {
  if (page.pageCount <= 1) return null;
  const href = (number: number) => transactionsHref(values, number);
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-center gap-1 text-sm">
      <PageStep href={page.page > 1 ? href(page.page - 1) : null} label="Previous" symbol="‹" />
      {pageNumbers(page.page, page.pageCount).map((number, index) =>
        number === 'gap' ? (
          <span key={`gap-${index}`} aria-hidden="true" className="px-1 text-faint">
            …
          </span>
        ) : (
          <Link
            key={number}
            href={href(number)}
            aria-label={`Page ${number}`}
            aria-current={number === page.page ? 'page' : undefined}
            className={`min-w-8 rounded-md px-2 py-1 text-center tabular-nums ${
              number === page.page
                ? 'bg-accent-tint font-medium text-accent-ink'
                : 'text-ink-soft hover:bg-sunken hover:text-ink'
            }`}
          >
            {number}
          </Link>
        ),
      )}
      <PageStep
        href={page.page < page.pageCount ? href(page.page + 1) : null}
        label="Next"
        symbol="›"
      />
    </nav>
  );
}

/** Previous or Next: a link while there is a page that way, faint at an end. */
function PageStep({ href, label, symbol }: { href: string | null; label: string; symbol: string }) {
  return href ? (
    <Link href={href} aria-label={label} className={GHOST_BUTTON_CLASS}>
      {symbol}
    </Link>
  ) : (
    <span aria-hidden="true" className={`${GHOST_BUTTON_CLASS} text-faint`}>
      {symbol}
    </span>
  );
}
