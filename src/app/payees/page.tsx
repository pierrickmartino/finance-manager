import type { Metadata } from 'next';
import { presetLabel } from '@/lib/analytics/period';
import { orderBySpend } from '@/lib/spend-order';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { swissToday } from '@/server/services/fx/dates';
import { countTransactionsWithPayee, listPayees, listPayeeTotals } from '@/server/services/payees';
import { listTransactions } from '@/server/services/transactions';
import { PayeeDetail } from './payee-detail';
import { PayeeList } from './payee-list';
import { PeriodPendingProvider, PeriodPendingRegion } from '@/app/analytics/period-pending';
import { PayeesPeriodControl } from './payees-period-control';
import { payeesHref, payeesLocationOf } from './location';
import { filterPayees, selectPayee } from './view';
import { CreatePayeeForm } from './create-payee-form';
import { PayeesPrototype } from './prototype';
import { ProtoPeriodControl } from './prototype/shared';
import { PAYEES_VARIANTS, payeesVariantOf } from './prototype/variants';
import { PrototypeSwitcher } from '@/components/prototype-switcher';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { TitleRow } from '@/components/title-row';

export const metadata: Metadata = { title: 'Payees · Finance Manager' };

/** How many of the selected Payee's Transactions the detail pane lists. */
const RECENT_COUNT = 10;

interface PayeesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * The managed list of Payees (spec 45-47), as master / detail, read over the page's own Period
 * (`?period=`, Last 12 months by default): the Payees on the left, A-Z or by largest spend in the
 * Period (`?sort=spend`) and filtered by `?q=`, each with its Payee total; the selected one
 * (`?payee=`, else the first shown) and its latest Transactions on the right. A Payee is added
 * from the Add button, in the Add drawer (`?add=payee`, ADR-0046).
 */
export default async function PayeesPage({ searchParams }: PayeesPageProps) {
  const ctx = await getServiceContext();
  const today = swissToday();
  const params = await searchParams;
  const asked = payeesLocationOf(params);
  const variant = payeesVariantOf(params.variant); // PROTOTYPE
  const [payees, total, payeeTotals, fmt] = await Promise.all([
    listPayees(ctx),
    countTransactionsWithPayee(ctx),
    listPayeeTotals(ctx, today, asked.period),
    getFormatter(),
  ]);
  const totals = new Map(payeeTotals.map((payeeTotal) => [payeeTotal.payeeId, payeeTotal]));
  const filtered = filterPayees(payees, asked.query);
  const visible = asked.sort === 'spend' ? orderBySpend(filtered, totals) : filtered;
  const selected = selectPayee(payees, visible, asked.payeeId);
  const location = { ...asked, payeeId: selected?.id };
  const listed = selected
    ? await listTransactions(ctx, { payeeId: selected.id, pageSize: RECENT_COUNT })
    : null;

  return (
    <PeriodPendingProvider>
      <section className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <TitleRow aside={<AddButton choices={[{ kind: 'payee', item: 'Payee' }]} />}>
            <h1 className={PAGE_TITLE_CLASS}>Payees</h1>
          </TitleRow>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="text-sm text-muted">
              {payees.length} Payee{payees.length === 1 ? '' : 's'} · {total} Transaction
              {total === 1 ? '' : 's'}
            </p>
            {/* Keyed by location, so More shows the Period read once a pick arrives. */}
            {variant ? (
              <ProtoPeriodControl key={location.period} period={location.period} today={today} />
            ) : (
              <PayeesPeriodControl key={payeesHref(location)} location={location} today={today} />
            )}
          </div>
        </header>
        {variant ? (
          <PeriodPendingRegion>
            <PayeesPrototype
              key={variant}
              variant={variant}
              periodLabel={presetLabel(location.period, today)}
              payees={payees.map(({ id, name, website, transactionCount }) => ({
                id,
                name,
                website,
                totalMinor: totals.get(id)?.totalMinor ?? null,
                count: totals.get(id)?.transactionCount ?? 0,
                allTimeCount: transactionCount,
                intervals: totals.get(id)?.intervals ?? [],
              }))}
            />
          </PeriodPendingRegion>
        ) : (
          <PeriodPendingRegion className="grid items-start gap-6 md:grid-cols-[18rem_1fr] lg:grid-cols-[20rem_1fr]">
            <PayeeList payees={visible} totals={totals} location={location} fmt={fmt} />
            {selected ? (
              // Keyed by Payee, so opening another one (a merge's target) starts with its menu closed.
              <PayeeDetail
                key={selected.id}
                payee={selected}
                payeeTotal={totals.get(selected.id)}
                periodLabel={presetLabel(location.period, today)}
                payees={payees}
                recent={listed?.transactions ?? []}
                listedCount={listed?.total ?? 0}
                location={location}
                isNamed={asked.payeeId === selected.id}
                fmt={fmt}
              />
            ) : (
              <p className="text-sm text-muted">
                {payees.length === 0
                  ? 'No Payees yet. Add one, or type a new one on a Transaction.'
                  : 'Pick a Payee.'}
              </p>
            )}
          </PeriodPendingRegion>
        )}
        <AddDrawer
          kind="payee"
          title="Add Payee"
          description="Who a Transaction was paid to or received from. Add its website from its detail once it exists."
        >
          <CreatePayeeForm />
        </AddDrawer>
        {process.env.NODE_ENV !== 'production' && <PrototypeSwitcher variants={PAYEES_VARIANTS} />}
      </section>
    </PeriodPendingProvider>
  );
}
