import type { Metadata } from 'next';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { swissToday } from '@/server/services/fx/dates';
import { countTransactionsWithPayee, listPayees, listPayeeTotals } from '@/server/services/payees';
import { listTransactions } from '@/server/services/transactions';
import { PayeeDetail } from './payee-detail';
import { PayeeList } from './payee-list';
import { orderBySpend, parsePayeeSort } from './sort';
import { filterPayees, selectPayee } from './view';
import { PAGE_TITLE_CLASS } from '@/components/surface';

export const metadata: Metadata = { title: 'Payees · Finance Manager' };

/** How many of the selected Payee's Transactions the detail pane lists. */
const RECENT_COUNT = 10;

interface PayeesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * The managed list of Payees (spec 45-47), as master / detail: the Payees on the left, A-Z or
 * by largest 12-month spend (`?sort=spend`) and filtered by `?q=`, each with its Payee total; the
 * selected one (`?payee=`, else the first shown) and its latest Transactions on the right.
 */
export default async function PayeesPage({ searchParams }: PayeesPageProps) {
  const ctx = await getServiceContext();
  const [payees, total, payeeTotals, fmt, params] = await Promise.all([
    listPayees(ctx),
    countTransactionsWithPayee(ctx),
    listPayeeTotals(ctx, swissToday()),
    getFormatter(),
    searchParams,
  ]);
  const totals = new Map(payeeTotals.map((payeeTotal) => [payeeTotal.payeeId, payeeTotal]));
  const query = typeof params.q === 'string' ? params.q : '';
  const sort = parsePayeeSort(params.sort);
  const filtered = filterPayees(payees, query);
  const visible = sort === 'spend' ? orderBySpend(filtered, totals) : filtered;
  const selected = selectPayee(
    payees,
    visible,
    typeof params.payee === 'string' ? params.payee : undefined,
  );
  const recent = selected
    ? (await listTransactions(ctx, { payeeId: selected.id, pageSize: RECENT_COUNT })).transactions
    : [];

  return (
    <section className="flex flex-col gap-6">
      <header>
        <h1 className={PAGE_TITLE_CLASS}>Payees</h1>
        <p className="text-sm text-muted">
          {payees.length} Payee{payees.length === 1 ? '' : 's'} · {total} Transaction
          {total === 1 ? '' : 's'}
        </p>
      </header>
      <div className="grid items-start gap-6 md:grid-cols-[16rem_1fr] lg:grid-cols-[18rem_1fr]">
        <PayeeList
          payees={visible}
          totals={totals}
          selectedId={selected?.id}
          query={query}
          sort={sort}
          fmt={fmt}
        />
        {selected ? (
          // Keyed by Payee, so opening another one (a merge's target) starts with its menu closed.
          <PayeeDetail
            key={selected.id}
            payee={selected}
            transactionCountInWindow={totals.get(selected.id)?.transactionCount ?? 0}
            payees={payees}
            recent={recent}
            fmt={fmt}
          />
        ) : (
          <p className="text-sm text-muted">
            {payees.length === 0
              ? 'No Payees yet. Add one here, or type a new one on a Transaction.'
              : 'Pick a Payee.'}
          </p>
        )}
      </div>
    </section>
  );
}
