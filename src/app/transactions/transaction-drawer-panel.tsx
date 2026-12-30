import { Icon } from '@/components/app-shell/icon';
import type { ReactElement, ReactNode } from 'react';
import { GHOST_BUTTON_CLASS, KEY_HINT_CLASS, GO_LINK_CLASS } from '@/components/surface';
import { GuardedLink, UnsavedChangesGuard } from '@/components/unsaved-changes';
import type { Formatter } from '@/lib/format';
import { TRANSACTION_MORPH } from '@/lib/transaction-morph';
import { BankDetails } from './[id]/bank-details';
import { DETAIL_PANEL_CLASS } from './[id]/detail-layout';
import { ListStepper } from './[id]/list-stepper';
import { SplitSection } from './[id]/split-section';
import { transactionBadges } from './[id]/transaction-badges';
import { TransactionHeader } from './[id]/transaction-header';
import {
  ClassificationPanel,
  DeleteTransaction,
  HistoryPanel,
  TransactionActions,
  TransferPanel,
} from './[id]/transaction-sections';
import type { TransactionView } from './[id]/transaction-view';
import type { TransactionPlace } from '@/server/services/transactions';
import {
  transactionDetailHref,
  transactionsHref,
  transactionStepHref,
  type ListValues,
} from './search';
import { transactionName } from './transaction-display';
import { TransactionDrawer } from './transaction-drawer';

interface TransactionDrawerPanelProps {
  view: TransactionView<TransactionPlace>;
  fmt: Formatter;
  /** The Transactions list's filters, which the drawer steps through. */
  values: ListValues;
  /** The list page on screen behind the drawer, which closing it keeps. */
  page: number;
}

/**
 * The Transaction drawer's content (ADR-0024) over the Transactions list: Previous and Next step
 * through the list (across its pages), and "Full page" keeps it as the detail's list.
 */
export function TransactionDrawerPanel({
  view,
  fmt,
  values,
  page,
}: TransactionDrawerPanelProps): ReactElement {
  const { transaction, place } = view;
  const nextHref = place && transactionStepHref(values, place, 'next');
  return (
    <TransactionDrawerContent
      view={view}
      fmt={fmt}
      closeHref={transactionsHref(values, page)}
      stepper={
        place && (
          <ListStepper
            place={place}
            previousHref={transactionStepHref(values, place, 'previous')}
            nextHref={nextHref}
          />
        )
      }
      nextHref={nextHref}
      fullPageHref={transactionDetailHref(transaction.id, values)}
      // A Transfer's other side opens in the drawer too, over the same list.
      counterpartHref={(id) => transactionsHref(values, 1, id)}
      actions={<TransactionActions transaction={transaction} />}
      deletion={
        <DeleteTransaction transaction={transaction} list={{ kind: 'transactions', values }} />
      }
    />
  );
}

interface TransactionDrawerContentProps {
  view: TransactionView;
  fmt: Formatter;
  /** The list behind the drawer, without it. */
  closeHref: string;
  /** Previous and Next through the list; nothing without a place in it. */
  stepper: ReactNode;
  /** The list's next Transaction, which "Save and next" opens; null at its end. */
  nextHref: string | null;
  /** The Transaction detail's page, keeping the same list. */
  fullPageHref: string;
  /** Where a Transfer's other side opens. */
  counterpartHref: (id: string) => string;
  /** The header's actions: edit details. */
  actions: ReactNode;
  /** Delete Transaction, at the drawer's foot. */
  deletion: ReactNode;
}

/**
 * The Transaction drawer (ADR-0024) over a list, the Transactions list or a Ledger: a bar to
 * close it, step to the previous or next Transaction of the list and open the Transaction
 * detail's page, then the detail itself in one column: the bank's description under the
 * header, then the classification, what a Transaction is usually opened for, with Split and
 * Transfer as a row of two actions until one is set. Unsaved edits are asked about before any of these leave them.
 */
export function TransactionDrawerContent({
  view,
  fmt,
  closeHref,
  stepper,
  nextHref,
  fullPageHref,
  counterpartHref,
  actions,
  deletion,
}: TransactionDrawerContentProps): ReactElement {
  const { transaction } = view;
  const isLinkedOrSplit = transaction.splitLines.length > 0 || transaction.transferId !== null;
  const split = (isCompact: boolean) => (
    <SplitSection
      transaction={transaction}
      groups={view.groups}
      payees={view.payees}
      lineTransfers={view.lineTransfers}
      tranches={view.tranches}
      fmt={fmt}
      counterpartHref={counterpartHref}
      className={`${DETAIL_PANEL_CLASS} gap-4`}
      isCompact={isCompact}
    />
  );
  return (
    <UnsavedChangesGuard>
      <TransactionDrawer
        transactionId={transaction.id}
        label={transactionName(transaction)}
        closeHref={closeHref}
      >
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule bg-paper px-4 sm:px-6 py-3">
          <GuardedLink
            href={closeHref}
            scroll={false}
            aria-keyshortcuts="Escape"
            className={GHOST_BUTTON_CLASS}
          >
            <Icon name="close" className="size-4" />
            Close
            <kbd aria-hidden="true" className={KEY_HINT_CLASS}>
              esc
            </kbd>
          </GuardedLink>
          {stepper}
          <GuardedLink
            href={fullPageHref}
            transitionTypes={TRANSACTION_MORPH}
            className={`ml-auto ${GO_LINK_CLASS}`}
          >
            Full page
            <Icon name="external" className="size-4 text-muted" />
          </GuardedLink>
        </div>
        <div className="flex flex-col gap-6 px-4 pt-6 pb-12 sm:px-6">
          <TransactionHeader
            transaction={transaction}
            badges={transactionBadges(transaction, view.classification)}
            fmt={fmt}
            actions={actions}
            morphPart="drawer"
          />
          {/* The bank's own words, the evidence for classifying it, right under its cleaned name. */}
          {!transaction.isManual && (
            <p className="-mt-2 px-1 text-sm break-words text-ink-soft [overflow-wrap:anywhere]">
              <span className="text-muted">Bank description · </span>
              {transaction.rawDescription}
            </p>
          )}
          {/* Keyed: stepping to another Transaction starts its forms afresh, drafts and all. */}
          <div key={transaction.id} className="flex flex-col gap-6">
            <ClassificationPanel view={view} nextHref={nextHref} />
            {isLinkedOrSplit ? (
              <>
                {split(false)}
                <TransferPanel view={view} fmt={fmt} counterpartHref={counterpartHref} />
              </>
            ) : (
              // Neither yet: two actions in a row, each opening its form under the row.
              <div
                role="group"
                aria-label="Split or link"
                className="-mt-1 flex flex-wrap items-center gap-2"
              >
                {split(true)}
                <TransferPanel view={view} fmt={fmt} counterpartHref={counterpartHref} isCompact />
              </div>
            )}
            <BankDetails transaction={transaction} fmt={fmt} className={DETAIL_PANEL_CLASS} />
            <HistoryPanel view={view} fmt={fmt} isOpen={false} />
          </div>
          {deletion}
        </div>
      </TransactionDrawer>
    </UnsavedChangesGuard>
  );
}
