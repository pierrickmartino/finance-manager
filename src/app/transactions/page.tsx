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
import {
  bulkFilterOf,
  pickSelected,
  readTransactionSearch,
  transactionDetailHref,
  transactionsHref,
  type SearchValues,
} from './search';
import { TransactionList } from './transaction-list';
import { TransactionPreview } from './transaction-preview';
import { PrototypeSwitcher } from '@/components/prototype-switcher';
import {
  DRAWER_VARIANTS,
  DrawerLayout,
  InlineDetail,
  loadDrawer,
  readDrawerVariant,
} from './prototype-drawer';
import { TransactionToolbar } from './transaction-toolbar';
import { pageNumbers } from './toolbar';
import { GHOST_BUTTON_CLASS, PAGE_TITLE_CLASS } from '@/components/surface';

export const metadata: Metadata = { title: 'Transactions · Finance Manager' };

interface TransactionsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function loadPage(
  query: TransactionQuery | null,
): Promise<{ page: TransactionPage | null; error: string | null }> {
  if (!query) return { page: null, error: null };
  try {
    return { page: await listTransactions(await getServiceContext(), query), error: null };
  } catch (error: unknown) {
    if (error instanceof ServiceError) return { page: null, error: error.message };
    throw error;
  }
}

/**
 * Master / detail: the search toolbar over the matching Transactions and (from `xl` up) a
 * preview of the selected one, so reviewing many Transactions never leaves the page.
 */
export default async function TransactionsPage({ searchParams }: TransactionsPageProps) {
  const fmt = await getFormatter();
  const rawSearchParams = await searchParams;
  const search = readTransactionSearch(rawSearchParams, fmt.settings.numberFormat);
  const ctx = await getServiceContext();
  const [{ page, error: queryError }, accounts, groups, payees, tags] = await Promise.all([
    loadPage(search.query),
    listAccounts(ctx),
    listCategoryGroups(ctx),
    listPayees(ctx),
    listTags(ctx),
  ]);
  const error = search.error ?? queryError;
  const selected = page && pickSelected(page.transactions, search.selected);
  // PROTOTYPE: `?open=1` opens the selected row in a drawer (prototype-drawer.tsx).
  const variant = readDrawerVariant(rawSearchParams.variant);
  const drawer =
    page && selected && rawSearchParams.open === '1'
      ? await loadDrawer({
          ctx,
          variant,
          id: selected.id,
          rows: page.transactions,
          values: search.values,
          page: page.page,
          groups,
          payees,
          tags,
          fmt,
        })
      : null;

  return (
    <section className="flex flex-col gap-6">
      <h1 className={PAGE_TITLE_CLASS}>Transactions</h1>
      <TransactionToolbar
        values={search.values}
        lists={{ accounts, groups, payees, tags }}
        fmt={fmt}
      />
      <DrawerLayout
        variant={variant}
        drawer={drawer}
        list={
          <div className="flex min-w-0 flex-col gap-3">
            {error && <FieldError message={error} />}
            {page &&
              search.query &&
              (page.transactions.length === 0 ? (
                <p className="text-sm text-muted">No Transactions match.</p>
              ) : (
                <>
                  <p className="text-sm text-ink-soft">
                    {page.total} Transaction{page.total === 1 ? '' : 's'}
                  </p>
                  <TransactionList
                    // A new page or filter mounts a new list, so the selection clears.
                    key={transactionsHref(search.values, page.page)}
                    transactions={page.transactions}
                    values={search.values}
                    page={page.page}
                    total={page.total}
                    filter={bulkFilterOf(search.query)}
                    selectedId={selected?.id ?? null}
                    lists={{ groups, payeeNames: payees.map((payee) => payee.name), tags }}
                    drawer={{
                      variant,
                      openId: drawer?.transaction.id ?? null,
                      inline: drawer && variant === 'C' ? <InlineDetail drawer={drawer} /> : null,
                    }}
                  >
                    <Pagination values={search.values} page={page} />
                  </TransactionList>
                </>
              ))}
          </div>
        }
        preview={
          selected && (
            <TransactionPreview
              fmt={fmt}
              transaction={selected}
              detailHref={transactionDetailHref(selected.id, search.values)}
            />
          )
        }
      />
      <PrototypeSwitcher
        variants={DRAWER_VARIANTS}
        current={variant}
        storageKey="prototype:transaction-drawer"
      />
    </section>
  );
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
