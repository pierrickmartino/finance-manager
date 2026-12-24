import { Icon } from '@/components/app-shell/icon';
import type { ReactElement, ReactNode } from 'react';
import { KEY_HINT_CLASS, GO_LINK_CLASS, STEP_LINK_DISABLED_CLASS } from '@/components/surface';
import { GuardedLink } from '@/components/unsaved-changes';
import { LIST_STEP_KEYS } from '@/lib/list-step-keys';
import type { ListPlace } from './detail-list';
import { ListStepKeys } from '@/components/list-step-keys';

interface ListStepperProps {
  /** Its place in the list it steps through. */
  place: Pick<ListPlace, 'matches' | 'position' | 'total'>;
  /** The list's name, for its navigation landmark. */
  listName?: string;
  /**
   * Where Previous and Next go, null at an end: the neighbours' details on the Transaction
   * detail (ADR-0013), the list with them open in the Transaction drawer (ADR-0024).
   */
  previousHref: string | null;
  nextHref: string | null;
}

/**
 * "<Icon name="collapse" className="size-4 shrink-0" />
        Previous · 12 of 48 · Next
        <Icon name="expand" className="size-4 shrink-0" />" on a Transaction detail opened from the Transactions list,
 * and in the Transaction drawer
 * ("12/48" on narrow screens), with `k` / `j` as their keys. A Transaction that no longer
 * matches the list (just classified out of it, or a Transfer counterpart outside it) shows
 * "— of 19" and says so; it still steps to its neighbours in the list's order. An end with no
 * neighbour is shown but is not a link, so the list never wraps round. The count is a polite
 * status, so a screen reader announces it as it changes (story 35).
 */
export function ListStepper({
  place,
  listName = 'Transactions list',
  previousHref,
  nextHref,
}: ListStepperProps): ReactElement {
  const position = place.position ?? '—';
  return (
    <nav aria-label={listName} className="flex flex-wrap items-center gap-3 text-sm">
      <ListStepKeys previousHref={previousHref} nextHref={nextHref} />
      <Step href={previousHref} label="Previous Transaction" shortcut={LIST_STEP_KEYS.previous}>
        <Icon name="collapse" className="size-4 shrink-0" />
        Previous
      </Step>
      <p role="status" className="flex flex-wrap items-center gap-x-3 text-muted">
        <span className="tabular-nums">
          <span aria-hidden="true" className="sm:hidden">
            {position}/{place.total}
          </span>
          <span className="sr-only sm:not-sr-only">
            {position} of {place.total}
          </span>
        </span>
        {!place.matches && <span>No longer matches this list</span>}
      </p>
      <Step href={nextHref} label="Next Transaction" shortcut={LIST_STEP_KEYS.next}>
        Next
        <Icon name="expand" className="size-4 shrink-0" />
      </Step>
    </nav>
  );
}

interface StepProps {
  href: string | null;
  label: string;
  /** The key that follows this step, shown as a hint beside it. */
  shortcut: string;
  children: ReactNode;
}

function Step({ href, label, shortcut, children }: StepProps): ReactElement {
  const hint = (
    <kbd aria-hidden="true" className={KEY_HINT_CLASS}>
      {shortcut}
    </kbd>
  );
  if (!href) {
    return (
      <span aria-disabled="true" className={STEP_LINK_DISABLED_CLASS}>
        {children}
        {hint}
      </span>
    );
  }
  return (
    <GuardedLink
      href={href}
      aria-label={label}
      aria-keyshortcuts={shortcut}
      className={GO_LINK_CLASS}
    >
      {children}
      {hint}
    </GuardedLink>
  );
}
