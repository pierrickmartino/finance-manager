import type { ReactElement } from 'react';
import {
  accountHref,
  ledgerDetailHref,
  type AccountTile,
  type LedgerList,
} from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import type { LedgerPlace } from '@/server/services/transactions';
import { ListStepper } from '../../transactions/[id]/list-stepper';
import {
  DeleteTransaction,
  TransactionActions,
} from '../../transactions/[id]/transaction-sections';
import type { TransactionView } from '../../transactions/[id]/transaction-view';
import { TransactionDrawerContent } from '../../transactions/transaction-drawer-panel';

interface LedgerDrawerPanelProps {
  view: TransactionView<LedgerPlace>;
  fmt: Formatter;
  /** The Ledger behind the drawer: its Account and Period preset. */
  ledger: LedgerList;
  /** The tile the Transaction was opened from, open again once the drawer closes. */
  tile: AccountTile;
}

/**
 * The Transaction drawer over an Account's Ledger (ADR-0024): Previous and Next step through the
 * Ledger in its order, oldest first, within its Period, and "Full page" keeps the Ledger as the
 * detail's list (ADR-0013). Closing it returns to the tile it was opened from, Period kept.
 */
export function LedgerDrawerPanel({
  view,
  fmt,
  ledger,
  tile,
}: LedgerDrawerPanelProps): ReactElement {
  const { transaction, place } = view;
  const ledgerHref = (selected?: string) =>
    accountHref(ledger.accountId, {
      period: ledger.preset,
      selected,
      tile,
      origin: ledger.origin,
    });
  const stepHref = (id: string | null) => (id ? ledgerHref(id) : null);
  return (
    <TransactionDrawerContent
      view={view}
      fmt={fmt}
      closeHref={ledgerHref()}
      stepper={
        place && (
          <ListStepper
            place={place}
            listName="Ledger"
            previousHref={stepHref(place.previousId)}
            nextHref={stepHref(place.nextId)}
          />
        )
      }
      nextHref={place ? stepHref(place.nextId) : null}
      fullPageHref={ledgerDetailHref(transaction.id, ledger)}
      // A Transfer's other side opens in the drawer too, over the same Ledger.
      counterpartHref={ledgerHref}
      actions={<TransactionActions transaction={transaction} />}
      deletion={<DeleteTransaction transaction={transaction} list={{ kind: 'ledger', ledger }} />}
    />
  );
}
