import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  accountHref,
  ledgerDetailHref,
  readLedgerList,
  type LedgerList,
} from '@/lib/accounts/links';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { BackToTransactions } from '../back-to-list';
import {
  readDetailList,
  transactionDetailHref,
  transactionsBackHref,
  type SearchValues,
} from '../search';
import { BankDetails } from './bank-details';
import { DETAIL_COLUMNS_CLASS, DETAIL_PANEL_CLASS, DETAIL_TOP_LINE_CLASS } from './detail-layout';
import { ListStepper } from './list-stepper';
import { SplitSection } from './split-section';
import { transactionBadges } from './transaction-badges';
import { TransactionHeader } from './transaction-header';
import {
  ClassificationPanel,
  HistoryPanel,
  TransactionActions,
  TransferPanel,
} from './transaction-sections';
import { loadTransactionView } from './transaction-view';

export const metadata: Metadata = { title: 'Transaction · Finance Manager' };

/**
 * The narrow left column stays in view at the top of the screen while the wide
 * one scrolls; if it is taller than the screen, it scrolls on its own so nothing is out of reach.
 * The padding keeps the cards' shadows from being clipped by the overflow.
 */
const EDITS_COLUMN =
  'flex min-w-0 flex-col gap-5 lg:sticky lg:top-6 lg:-m-1 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:p-1';

interface TransactionPageProps {
  params: Promise<{ id: string }>;
  /** The Transactions list it was opened from, if any (ADR-0013). */
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * One Transaction (spec 38, 48, 63-65, 116). A one-line header says what happened; beneath it,
 * its Split across the full width (its table needs the room), then two columns. On the left,
 * narrow and kept in view, what to do with it as a whole: classify (with the fields locked
 * against Rules) and link as a Transfer. On the right, wide, what is known about it: the bank
 * fields and its History. The Transaction drawer shows the same parts in one column (ADR-0024).
 */
export default async function TransactionPage({ params, searchParams }: TransactionPageProps) {
  const { id } = await params;
  const fmt = await getFormatter();
  const query = await searchParams;
  // Opened from a Ledger, the detail steps through it; else through the Transactions list, if any.
  const ledger = readLedgerList(query);
  const listSearch = ledger ? null : readDetailList(query, fmt.settings.numberFormat);
  const listFilters = listSearch?.values ?? null;
  const view = await loadTransactionView(await getServiceContext(), id, ledger ?? listSearch);
  if (!view) notFound();
  const { transaction, place, ledgerPlace } = view;
  // A Transfer's other side opens within the same list, if any (spec #152, story 23).
  const counterpartHref = (counterpartId: string) =>
    ledger
      ? ledgerDetailHref(counterpartId, ledger)
      : transactionDetailHref(counterpartId, listFilters);

  return (
    <section className="flex flex-col gap-5">
      <div className={DETAIL_TOP_LINE_CLASS}>
        {ledger ? (
          <>
            <BackToTransactions
              href={accountHref(ledger.accountId, {
                period: ledger.period,
                selected: transaction.id,
              })}
              listName="Ledger"
            />
            {ledgerPlace && (
              <ListStepper
                place={ledgerPlace}
                listName="Ledger"
                previousHref={ledgerNeighbourHref(ledgerPlace.previousId, ledger)}
                nextHref={ledgerNeighbourHref(ledgerPlace.nextId, ledger)}
              />
            )}
          </>
        ) : (
          <>
            <BackToTransactions href={transactionsBackHref(listFilters, place, transaction.id)} />
            {listFilters && place && (
              <ListStepper
                place={place}
                previousHref={neighbourHref(place.previousId, listFilters)}
                nextHref={neighbourHref(place.nextId, listFilters)}
              />
            )}
          </>
        )}
      </div>
      <TransactionHeader
        transaction={transaction}
        badges={transactionBadges(transaction, view.classification)}
        fmt={fmt}
        actions={
          <TransactionActions
            transaction={transaction}
            listFilters={listFilters}
            ledger={ledger ?? undefined}
          />
        }
        morphPart="detail"
      />
      <SplitSection
        transaction={transaction}
        groups={view.groups}
        payees={view.payees}
        lineTransfers={view.lineTransfers}
        fmt={fmt}
        counterpartHref={counterpartHref}
        className={`${DETAIL_PANEL_CLASS} gap-4`}
      />
      <div className={DETAIL_COLUMNS_CLASS}>
        <aside aria-label="Classify and link" className={EDITS_COLUMN}>
          <ClassificationPanel view={view} />
          <TransferPanel view={view} fmt={fmt} counterpartHref={counterpartHref} />
        </aside>
        <div className="flex min-w-0 flex-col gap-5">
          <BankDetails transaction={transaction} fmt={fmt} className={DETAIL_PANEL_CLASS} />
          <HistoryPanel view={view} fmt={fmt} isOpen />
        </div>
      </div>
    </section>
  );
}

/** A neighbour's Transaction detail, within the same list; null past an end. */
function neighbourHref(id: string | null, listFilters: SearchValues): string | null {
  return id ? transactionDetailHref(id, listFilters) : null;
}

/** A neighbour's Transaction detail, within the same Ledger; null past an end. */
function ledgerNeighbourHref(id: string | null, ledger: LedgerList): string | null {
  return id ? ledgerDetailHref(id, ledger) : null;
}
