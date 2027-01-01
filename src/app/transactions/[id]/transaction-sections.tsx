import { GoLink } from '@/components/links';
import { EditManualTransactionForm } from '@/app/accounts/[id]/edit-manual-transaction-form';
import { ActionForm } from '@/components/action-form';
import { EditButton } from '@/components/edit-button';
import { EditDrawer } from '@/components/edit-drawer';
import { Button } from '@/components/ui/button';
import { CARD_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import {
  CLASSIFICATION_FIELD_LABELS,
  type Classification,
  type TransactionDetail,
} from '@/server/services/transactions';
import { historyHref } from '../../history/history-table';
import { ruleFromTransactionHref } from '../../rules/view';
import { HistoryTimeline } from '../../history/history-timeline';
import {
  deleteTransactionFromDetailAction,
  editClassificationAction,
  unlockFieldAction,
} from './actions';
import { ClassificationForm } from './classification-form';
import { DETAIL_PANEL_CLASS } from './detail-layout';
import type { DetailListRef } from './detail-list';
import { offeredSuggestion } from './suggestion';
import { SplitSection } from './split-section';
import { TransferSection } from './transfer-section';
import { transactionName } from '../transaction-display';
import type { TransactionView } from './transaction-view';

/*
 * The parts of a Transaction detail that its page and the Transaction drawer both show, each
 * laid out by its host: the page in two columns, the drawer in one.
 */

interface ClassificationPanelProps {
  view: TransactionView;
  /** The next Transaction of its list, for "Save and next"; null at its end or without one. */
  nextHref?: string | null;
}

/** Classify the Transaction, with the fields locked against Rules (spec 65). */
export function ClassificationPanel({ view, nextHref = null }: ClassificationPanelProps) {
  const { transaction, classification } = view;
  const suggestion = offeredSuggestion({
    suggestion: view.suggestion,
    hasPayee: classification.payee !== null,
    hasCategory: classification.category !== null,
    isSplit: classification.splitLines.length > 0,
    readableName: transactionName(transaction),
    payeeNames: view.payees.map((payee) => payee.name),
  });
  return (
    <section aria-labelledby="classification" className={DETAIL_PANEL_CLASS}>
      <h2 id="classification" className={SECTION_TITLE_CLASS}>
        Classification
      </h2>
      <ClassificationForm
        // Another Transaction mounts a fresh form, so a draft never carries over to it.
        key={transaction.id}
        classification={classification}
        groups={view.groups}
        payeeNames={view.payees.map((payee) => payee.name)}
        tagNames={view.tags.map((tag) => tag.name)}
        action={editClassificationAction.bind(null, transaction.id)}
        nextHref={nextHref}
        suggestion={suggestion}
        accountId={transaction.accountId}
        tranches={view.tranches}
      />
      <LockedFields classification={classification} />
      <GoLink href={ruleFromTransactionHref(transaction.id)} className="self-start">
        Create Rule from this Transaction
      </GoLink>
    </section>
  );
}

interface TransferPanelProps {
  view: TransactionView;
  fmt: Formatter;
  /** Where a Transfer's other side opens. */
  counterpartHref: (transactionId: string) => string;
  /** In the row of actions, while not in a Transfer (see `TransferSection`). */
  isCompact?: boolean;
}

/** Link the Transaction as a Transfer; nothing for a split one, linked by its Split lines (ADR-0005). */
export function TransferPanel({
  view,
  fmt,
  counterpartHref,
  isCompact = false,
}: TransferPanelProps) {
  if (view.transaction.splitLines.length > 0) return null;
  return (
    <TransferSection
      transactionId={view.transaction.id}
      counterpart={view.counterpart}
      options={view.linkOptions}
      fmt={fmt}
      counterpartHref={counterpartHref}
      className={DETAIL_PANEL_CLASS}
      isCompact={isCompact}
    />
  );
}

type SplitPanelProps = TransferPanelProps;

/** The Transaction's Split as a card, or in the row of actions, while there is none, its button. */
export function SplitPanel({ view, fmt, counterpartHref, isCompact = false }: SplitPanelProps) {
  return (
    <SplitSection
      transaction={view.transaction}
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
}

/** Whether a Split or a Transfer is set, and so has something to show. */
export const isLinkedOrSplit = ({ splitLines, transferId }: TransactionDetail): boolean =>
  splitLines.length > 0 || transferId !== null;

/**
 * Split and Transfer while neither is set: two actions in a row, each opening its form as a card
 * under the row, on the page as in the drawer.
 */
export function SplitOrLink(props: Omit<TransferPanelProps, 'isCompact'>) {
  return (
    <div
      role="group"
      aria-label="Split or link"
      className="-my-2 flex flex-wrap items-center gap-2"
    >
      <SplitPanel {...props} isCompact />
      <TransferPanel {...props} isCompact />
    </div>
  );
}

interface HistoryPanelProps {
  view: TransactionView;
  fmt: Formatter;
  /** Shown open on the Transaction detail's page; folded in the drawer, where it comes last. */
  isOpen: boolean;
}

/** The Transaction's History, and a link to it in the History page; nothing before any change. */
export function HistoryPanel({ view, fmt, isOpen }: HistoryPanelProps) {
  const { history, historyItems, transaction } = view;
  if (history.length === 0) return null;
  return (
    <details open={isOpen} className={`${CARD_CLASS} flex flex-col gap-3 p-4`}>
      <summary className="cursor-pointer text-sm font-semibold text-muted">
        History ({history.length})
      </summary>
      <div className="flex flex-col gap-3 pt-3">
        <HistoryTimeline
          entries={history}
          items={historyItems}
          fmt={fmt}
          label="Transaction History"
        />
        <GoLink
          href={historyHref({ entityType: 'transaction', entityId: transaction.id })}
          className="self-start"
        >
          Open in History
        </GoLink>
      </div>
    </details>
  );
}

interface TransactionActionsProps {
  transaction: TransactionDetail;
}

/**
 * The header's action: edit the details of a Manual transaction, in the Edit drawer
 * (`?edit=manual-transaction`, ADR-0058); nothing for an imported one.
 */
export function TransactionActions({ transaction }: TransactionActionsProps) {
  if (!transaction.isManual) return null;
  return (
    <>
      <EditButton kind="manual-transaction">Edit details</EditButton>
      <EditDrawer kind="manual-transaction" title="Edit Manual transaction">
        <EditManualTransactionForm transaction={transaction} />
      </EditDrawer>
    </>
  );
}

interface DeleteTransactionProps {
  transaction: TransactionDetail;
  /** The list it was opened from, which deleting it returns to. */
  list: DetailListRef;
}

/**
 * Delete Transaction, after a confirmation, at the foot of the detail: out of the way of the
 * classifying a Transaction is opened for, and last in the tab order rather than beside it.
 */
export function DeleteTransaction({ transaction, list }: DeleteTransactionProps) {
  const deleteAction = deleteTransactionFromDetailAction.bind(
    null,
    transaction.id,
    transaction.isManual,
    list,
  );
  return (
    <footer className="border-t border-rule pt-4">
      <ActionForm
        action={deleteAction}
        label="Delete Transaction"
        confirmMessage={
          transaction.isManual
            ? 'Delete this Manual transaction?'
            : 'Delete this Transaction? Importing its file again adds it back.'
        }
      >
        <Button type="submit" variant="destructive">
          Delete Transaction
        </Button>
      </ActionForm>
    </footer>
  );
}

/** The fields a manual edit locked against Rules, each with an Unlock button (spec 65). */
function LockedFields({ classification }: { classification: Classification }) {
  if (classification.lockedFields.length === 0) {
    return <p className="text-sm text-muted">No field is locked: Rules may classify it.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-ink-soft">Locked against Rules, because you edited them:</p>
      <ul aria-label="Locked fields" className="flex flex-wrap gap-2">
        {classification.lockedFields.map((field) => (
          <li key={field} className="flex items-center gap-2 text-sm">
            <span>{CLASSIFICATION_FIELD_LABELS[field]}</span>
            <ActionForm
              action={unlockFieldAction.bind(null, classification.transactionId, field)}
              label={`Unlock ${CLASSIFICATION_FIELD_LABELS[field]}`}
            >
              <Button
                type="submit"
                variant="secondary"
                aria-label={`Unlock ${CLASSIFICATION_FIELD_LABELS[field]}`}
              >
                Unlock
              </Button>
            </ActionForm>
          </li>
        ))}
      </ul>
    </div>
  );
}
