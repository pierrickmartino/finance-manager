import type { ReactElement } from 'react';
import { GHOST_BUTTON_CLASS, KEY_HINT_CLASS } from '@/components/surface';
import { GuardedLink, UnsavedChangesGuard } from '@/components/unsaved-changes';
import type { Formatter } from '@/lib/format';
import { BankDetails } from './[id]/bank-details';
import { DETAIL_PANEL_CLASS } from './[id]/detail-layout';
import { ListStepper } from './[id]/list-stepper';
import { SplitSection } from './[id]/split-section';
import { transactionBadges } from './[id]/transaction-badges';
import { TransactionHeader } from './[id]/transaction-header';
import {
  ClassificationPanel,
  HistoryPanel,
  TransactionActions,
  TransferPanel,
} from './[id]/transaction-sections';
import type { TransactionView } from './[id]/transaction-view';
import {
  transactionDetailHref,
  transactionsHref,
  transactionStepHref,
  type SearchValues,
} from './search';
import { transactionName } from './transaction-display';
import { TransactionDrawer } from './transaction-drawer';

interface TransactionDrawerPanelProps {
  view: TransactionView;
  fmt: Formatter;
  /** The Transactions list's filters, which the drawer steps through. */
  values: SearchValues;
  /** The list page on screen behind the drawer, which closing it keeps. */
  page: number;
}

/**
 * The Transaction drawer's content (ADR-0024): a bar to close it, step to the previous or next
 * Transaction of the list (across its pages) and open the Transaction detail's page, then the
 * detail itself in one column, the classification first: what a Transaction is usually opened
 * for. Unsaved edits are asked about before any of these leave them.
 */
export function TransactionDrawerPanel({
  view,
  fmt,
  values,
  page,
}: TransactionDrawerPanelProps): ReactElement {
  const { transaction, place } = view;
  const closeHref = transactionsHref(values, page);
  // A Transfer's other side opens in the drawer too, over the same list.
  const counterpartHref = (id: string) => transactionsHref(values, 1, id);
  return (
    <UnsavedChangesGuard>
      <TransactionDrawer
        transactionId={transaction.id}
        label={transactionName(transaction)}
        closeHref={closeHref}
      >
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule bg-paper px-5 py-3">
          <GuardedLink
            href={closeHref}
            scroll={false}
            aria-keyshortcuts="Escape"
            className={GHOST_BUTTON_CLASS}
          >
            ✕ Close
            <kbd aria-hidden="true" className={`${KEY_HINT_CLASS} ml-1.5`}>
              esc
            </kbd>
          </GuardedLink>
          {place && (
            <ListStepper
              place={place}
              previousHref={transactionStepHref(values, place, 'previous')}
              nextHref={transactionStepHref(values, place, 'next')}
            />
          )}
          <GuardedLink
            href={transactionDetailHref(transaction.id, values)}
            className="ml-auto text-sm text-muted hover:underline"
          >
            Full page ↗
          </GuardedLink>
        </div>
        <div className="flex flex-col gap-5 p-5 pb-10">
          <TransactionHeader
            transaction={transaction}
            badges={transactionBadges(transaction, view.classification)}
            fmt={fmt}
            actions={<TransactionActions transaction={transaction} listFilters={values} />}
            morphPart="drawer"
          />
          {/* Keyed: stepping to another Transaction starts its forms afresh, drafts and all. */}
          <div key={transaction.id} className="flex flex-col gap-5">
            <ClassificationPanel view={view} />
            <SplitSection
              transaction={transaction}
              groups={view.groups}
              payees={view.payees}
              lineTransfers={view.lineTransfers}
              fmt={fmt}
              counterpartHref={counterpartHref}
              className={`${DETAIL_PANEL_CLASS} gap-4`}
            />
            <TransferPanel view={view} fmt={fmt} counterpartHref={counterpartHref} />
            <BankDetails transaction={transaction} fmt={fmt} className={DETAIL_PANEL_CLASS} />
            <HistoryPanel view={view} fmt={fmt} isOpen={false} />
          </div>
        </div>
      </TransactionDrawer>
    </UnsavedChangesGuard>
  );
}
