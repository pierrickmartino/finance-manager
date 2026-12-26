'use client';

import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * The modal `<dialog>` that `ref`'s element stands in (the Transaction drawer), or null outside one;
 * undefined until known. Everything outside an open modal dialog is inert, so a floating layer opened
 * from inside it (a list, a calendar, the Edit drawer) has to be drawn in it, not in the page's body.
 */
export function useClosestDialog(
  ref: RefObject<HTMLElement | null>,
): HTMLDialogElement | null | undefined {
  const [dialog, setDialog] = useState<HTMLDialogElement | null | undefined>(undefined);
  useLayoutEffect(() => setDialog(ref.current?.closest('dialog') ?? null), [ref]);
  return dialog;
}
