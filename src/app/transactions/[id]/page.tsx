import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { namedMetadata } from '@/server/page-metadata';
import { getTransaction } from '@/server/services/transactions';
import { BackToList } from '../back-to-list';
import { transactionName } from '../transaction-display';
import { BankDetails } from './bank-details';
import { readDetailListOf, type DetailList } from './detail-list';
import { DETAIL_COLUMNS_CLASS, DETAIL_PANEL_CLASS, DETAIL_TOP_LINE_CLASS } from './detail-layout';
import { ListStepper } from './list-stepper';
import { transactionBadges } from './transaction-badges';
import { TransactionHeader } from './transaction-header';
import {
  ClassificationPanel,
  DeleteTransaction,
  HistoryPanel,
  isLinkedOrSplit,
  SplitOrLink,
  SplitPanel,
  TransactionActions,
  TransferPanel,
} from './transaction-sections';
import { loadTransactionView } from './transaction-view';

export async function generateMetadata({ params }: TransactionPageProps): Promise<Metadata> {
  const { id } = await params;
  return namedMetadata(async () =>
    transactionName(await getTransaction(await getServiceContext(), id)),
  );
}

/**
 * The narrow left column stays in view at the top of the screen while the wide
 * one scrolls; if it is taller than the screen, it scrolls on its own so nothing is out of reach.
 * The padding keeps the cards' shadows from being clipped by the overflow.
 */
const EDITS_COLUMN =
  'flex min-w-0 flex-col gap-6 lg:sticky lg:top-6 lg:-m-1 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:p-1';

interface TransactionPageProps {
  params: Promise<{ id: string }>;
  /** The list it was opened from, if any: the Transactions list or a Ledger (ADR-0013). */
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * One Transaction (spec 38, 48, 63-65, 116). A one-line header says what happened; beneath it,
 * its Split across the full width (its table needs the room) or, with neither a Split nor a
 * Transfer, the two actions that set one, then two columns. On the left, narrow and kept in view,
 * what it is as a whole: its classification (with the fields locked against Rules) and its Transfer. On the right, wide, what is known about it: the bank
 * fields and its History. The Transaction drawer shows the same parts in one column (ADR-0024).
 */
export default async function TransactionPage({ params, searchParams }: TransactionPageProps) {
  const [{ id }, query, fmt, ctx] = await Promise.all([
    params,
    searchParams,
    getFormatter(),
    getServiceContext(),
  ]);
  const list = readDetailListOf(query, fmt.settings.numberFormat);
  const view = await loadTransactionView(ctx, id, list);
  if (!view) notFound();
  const { transaction, place } = view;
  // A Transfer's other side opens within the same list, if any (spec #152, story 23).
  const counterpartHref = (counterpartId: string) => list.detailHref(counterpartId);

  return (
    <section className="flex flex-col gap-6">
      <div className={DETAIL_TOP_LINE_CLASS}>
        <BackToList href={list.backHref(transaction.id, place)} label={list.backLabel} />
        {place && (
          <ListStepper
            place={place}
            listName={list.name}
            previousHref={neighbourHref(place.previousId, list)}
            nextHref={neighbourHref(place.nextId, list)}
          />
        )}
      </div>
      <TransactionHeader
        transaction={transaction}
        badges={transactionBadges(transaction, view.classification)}
        fmt={fmt}
        actions={<TransactionActions transaction={transaction} />}
        morphPart="detail"
      />
      {isLinkedOrSplit(transaction) ? (
        <SplitPanel view={view} fmt={fmt} counterpartHref={counterpartHref} />
      ) : (
        <SplitOrLink view={view} fmt={fmt} counterpartHref={counterpartHref} />
      )}
      <div className={DETAIL_COLUMNS_CLASS}>
        <aside aria-label="Classify and link" className={EDITS_COLUMN}>
          <ClassificationPanel
            view={view}
            nextHref={place ? neighbourHref(place.nextId, list) : null}
          />
          {transaction.transferId && (
            <TransferPanel view={view} fmt={fmt} counterpartHref={counterpartHref} />
          )}
        </aside>
        <div className="flex min-w-0 flex-col gap-6">
          <BankDetails transaction={transaction} fmt={fmt} className={DETAIL_PANEL_CLASS} />
          <HistoryPanel view={view} fmt={fmt} isOpen />
        </div>
      </div>
      <DeleteTransaction transaction={transaction} list={list.ref} />
    </section>
  );
}

/** A neighbour's Transaction detail, within the same list; null past an end. */
function neighbourHref(id: string | null, list: DetailList): string | null {
  return id ? list.detailHref(id) : null;
}
