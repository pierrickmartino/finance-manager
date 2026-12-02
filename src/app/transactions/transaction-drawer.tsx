'use client';

import { useRouter } from 'next/navigation';
import { useLayoutEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { DRAWER_CLASS } from '@/components/surface';
import { useConfirmLeave } from '@/components/unsaved-changes';

/** The list row's link that opened a Transaction, focused again once its drawer closes. */
export const ROW_LINK_ATTRIBUTE = 'data-transaction-row';

interface TransactionDrawerProps {
  /** The Transaction shown; another one keeps the drawer open and scrolls it back to the top. */
  transactionId: string;
  /** Its name, for the dialog's accessible name. */
  label: string;
  /** The Transactions list without the drawer. */
  closeHref: string;
  children: ReactNode;
}

/**
 * The Transaction drawer (ADR-0024): the whole Transaction detail in a modal side drawer over
 * the Transactions list it was opened from. It is the list's URL that opens it, so the drawer
 * only shows it: a modal `<dialog>` keeps focus and the screen reader inside, Esc or a click on
 * the dimmed list closes it by going to `closeHref`, asking first when edits are unsaved, and
 * focus returns to the row that opened it. Must sit inside an `UnsavedChangesGuard`.
 */
export function TransactionDrawer({
  transactionId,
  label,
  closeHref,
  children,
}: TransactionDrawerProps): ReactElement {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const shownId = useRef(transactionId);
  const isPressOnBackdrop = useRef(false);
  const router = useRouter();
  const confirmLeave = useConfirmLeave();

  /** Closes the drawer unless the user keeps their unsaved edits; then it stays open. */
  function close() {
    if (confirmLeave()) router.push(closeHref, { scroll: false });
    else if (!dialog.current?.open) dialog.current?.showModal();
  }

  useLayoutEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => {
      const id = shownId.current;
      // Once the list has rendered without the drawer, back to the row that opened it.
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(`[${ROW_LINK_ATTRIBUTE}="${CSS.escape(id)}"]`)
          ?.focus({ preventScroll: true }),
      );
    };
  }, []);

  useLayoutEffect(() => {
    shownId.current = transactionId;
    body.current?.scrollTo({ top: 0 });
  }, [transactionId]);

  return (
    <dialog
      ref={dialog}
      aria-label={label}
      className={DRAWER_CLASS}
      onCancel={(event) => {
        // Esc: closing is a navigation, which may be refused, so the browser must not close it.
        event.preventDefault();
        close();
      }}
      // Closed anyway (the browser's second Esc ignores a refused cancel): navigate or reopen.
      onClose={close}
      onPointerDown={(event) => {
        isPressOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        // The dialog itself is only hit outside its content: on the dimmed list behind.
        if (isPressOnBackdrop.current && event.target === event.currentTarget) close();
      }}
    >
      <div ref={body} className="h-full overflow-y-auto overscroll-contain">
        {children}
      </div>
    </dialog>
  );
}
