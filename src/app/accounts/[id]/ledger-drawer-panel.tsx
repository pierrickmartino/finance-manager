import type { ReactElement } from 'react';
import { accountHref, ledgerDetailHref, type LedgerList } from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import { ListStepper } from '../../transactions/[id]/list-stepper';
import { TransactionActions } from '../../transactions/[id]/transaction-sections';
import type { TransactionView } from '../../transactions/[id]/transaction-view';
import { TransactionDrawerContent } from '../../transactions/transaction-drawer-panel';

interface LedgerDrawerPanelProps {
  view: TransactionView;
  fmt: Formatter;
  /** The Ledger behind the drawer: its Account and Period preset. */
  ledger: LedgerList;
}

/**
 * The Transaction drawer over an Account's Ledger (ADR-0024): Previous and Next step through the
 * Ledger in its order, oldest first, within its Period, and "Full page" keeps the Ledger as the
 * detail's list (ADR-0013). Closing it returns to the Ledger with its Period.
 */
export function LedgerDrawerPanel({ view, fmt, ledger }: LedgerDrawerPanelProps): ReactElement {
  const { transaction, ledgerPlace } = view;
  const ledgerHref = (selected?: string) =>
    accountHref(ledger.accountId, { period: ledger.period, selected });
  const stepHref = (id: string | null) => (id ? ledgerHref(id) : null);
  return (
    <TransactionDrawerContent
      view={view}
      fmt={fmt}
      closeHref={ledgerHref()}
      stepper={
        ledgerPlace && (
          <ListStepper
            place={ledgerPlace}
            listName="Ledger"
            previousHref={stepHref(ledgerPlace.previousId)}
            nextHref={stepHref(ledgerPlace.nextId)}
          />
        )
      }
      fullPageHref={ledgerDetailHref(transaction.id, ledger)}
      // A Transfer's other side opens in the drawer too, over the same Ledger.
      counterpartHref={ledgerHref}
      actions={<TransactionActions transaction={transaction} listFilters={null} ledger={ledger} />}
    />
  );
}
