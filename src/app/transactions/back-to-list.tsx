import { Icon } from '@/components/app-shell/icon';
import { GO_LINK_CLASS } from '@/components/surface';
import type { ReactElement } from 'react';
import { GuardedLink } from '@/components/unsaved-changes';
import { TRANSACTION_MORPH } from '@/lib/transaction-morph';

interface BackToListProps {
  /** The list to return to, from its `DetailList` (ADR-0013). */
  href: string;
  /** The list's name, after the arrow: "Transactions", "Ledger". */
  label: string;
}

/**
 * "← Transactions" or "← Ledger": back to the list the Transaction detail carries in its URL,
 * with the open Transaction (or its neighbour) open in the Transaction drawer. It is a
 * navigation, so the detail's header morphs back into the drawer's header (ADR-0012). Browser
 * back lands on the list the user came from, without the morph: React runs history traversals
 * synchronously. Asks before discarding unsaved edits on the Transaction detail.
 */
export function BackToList({ href, label }: BackToListProps): ReactElement {
  return (
    <GuardedLink
      href={href}
      transitionTypes={TRANSACTION_MORPH}
      aria-label={`Back to ${label}`}
      className={GO_LINK_CLASS}
    >
      <Icon name="arrowLeft" className="size-4 shrink-0 text-muted" />
      {label}
    </GuardedLink>
  );
}
