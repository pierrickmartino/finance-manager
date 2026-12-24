import { loadDataStart } from '@/server/services/analytics/data-start';
import { PeriodDates } from '@/components/period-dates';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import { presetDates, presetLabel } from '@/lib/analytics/period';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { swissToday } from '@/server/services/fx/dates';
import { countTransactionsWithPayee, listPayees, listPayeeTotals } from '@/server/services/payees';
import { listTransactions } from '@/server/services/transactions';
import { PayeeDetail } from './payee-detail';
import { PayeeMap } from './payee-map';
import { mapPayeeOf } from './map-model';
import { PeriodPendingProvider, PeriodPendingRegion } from '@/app/analytics/period-pending';
import { PayeesPeriodControl } from './payees-period-control';
import { payeesHref, payeesLocationOf } from './location';
import { CreatePayeeForm } from './create-payee-form';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';

export const metadata: Metadata = { title: 'Payees · Finance Manager' };

/** How many of the selected Payee's Transactions its detail lists. */
const RECENT_COUNT = 10;

interface PayeesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * The managed Payees (spec 45-47) as a map of the Period's money out (`?period=`, Last 12 months by
 * default; ADR-0052), filtered by `?q=`. The one the URL names (`?payee=`) is open in the map's
 * place, with its edits and latest Transactions. A Payee is added from the Add button, in the Add
 * drawer (`?add=payee`, ADR-0046).
 */
export default async function PayeesPage({ searchParams }: PayeesPageProps) {
  const ctx = await getServiceContext();
  const today = swissToday();
  const asked = payeesLocationOf(await searchParams);
  const [payees, total, payeeTotals, dataStart, fmt] = await Promise.all([
    listPayees(ctx),
    countTransactionsWithPayee(ctx),
    listPayeeTotals(ctx, today, asked.period),
    loadDataStart(ctx),
    getFormatter(),
  ]);
  const dates = presetDates(today, dataStart.firstTransaction, fmt.date);
  const totals = new Map(payeeTotals.map((payeeTotal) => [payeeTotal.payeeId, payeeTotal]));
  const selected = payees.find(({ id }) => id === asked.payeeId);
  const location = { ...asked, payeeId: selected?.id };
  const listed = selected
    ? await listTransactions(ctx, { payeeId: selected.id, pageSize: RECENT_COUNT })
    : null;

  return (
    <PeriodPendingProvider>
      <section className="flex flex-col gap-6">
        <PageHeader
          title="Payees"
          context={
            <>
              <PeriodDates dates={dates[location.period]} presetDates={dates} />
              <p>
                {payees.length} Payee{payees.length === 1 ? '' : 's'} · {total} Transaction
                {total === 1 ? '' : 's'}
              </p>
            </>
          }
          // Keyed by location, so More shows the Period read once a pick arrives.
          period={
            <PayeesPeriodControl key={payeesHref(location)} location={location} today={today} />
          }
          primary={<AddButton choices={[{ kind: 'payee', item: 'Payee' }]} />}
        />
        <PeriodPendingRegion>
          <PayeeMap
            payees={payees.map((payee) => mapPayeeOf(payee, totals.get(payee.id)))}
            location={location}
            periodLabel={presetLabel(location.period, today)}
            detail={
              selected && (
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
                  fmt={fmt}
                />
              )
            }
          />
        </PeriodPendingRegion>
        <AddDrawer
          kind="payee"
          title="Add Payee"
          description="Who a Transaction was paid to or received from. Add its website from its detail once it exists."
        >
          <CreatePayeeForm />
        </AddDrawer>
      </section>
    </PeriodPendingProvider>
  );
}
