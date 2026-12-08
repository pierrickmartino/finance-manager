'use client';

import { useRef, type MouseEvent, type PointerEvent } from 'react';

/** The handlers a modal `<dialog>` spreads to close on a click on its backdrop. */
export interface BackdropCloseHandlers {
  onPointerDown: (event: PointerEvent<HTMLDialogElement>) => void;
  onClick: (event: MouseEvent<HTMLDialogElement>) => void;
}

/**
 * Closes a modal `<dialog>` when a click lands on its backdrop: the dimmed page behind it. The
 * dialog element itself is only hit outside its content, so a click whose press and release are
 * both on it is one on the backdrop. A press that starts inside (selecting text, say) and ends
 * outside does not close it.
 */
export function useBackdropClose(close: () => void): BackdropCloseHandlers {
  const isPressOnBackdrop = useRef(false);
  return {
    onPointerDown: (event) => {
      isPressOnBackdrop.current = event.target === event.currentTarget;
    },
    onClick: (event) => {
      if (isPressOnBackdrop.current && event.target === event.currentTarget) close();
    },
  };
}
