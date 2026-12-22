'use client';

import { motion, useIsPresent } from 'motion/react';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import {
  BACKDROP_CLASS,
  GHOST_BUTTON_CLASS,
  OPEN_TILE_CLASS,
  SECTION_TITLE_CLASS,
  TILE_RADIUS,
} from '@/components/surface';

/** Tile and open tile are one element to the eye: it grows, then settles without a bounce. */
export const GROW = { type: 'spring', stiffness: 320, damping: 36 } as const;
/** The name an open tile shares with the tile it grows from. */
export const layoutIdOf = (id: string) => `account-tile-${id}`;

/** Clear of the Ledger's sticky heads and month (`ROW_ANCHOR_CLASS`). */
const ANCHOR_MARGIN_PX = 80;

/**
 * Brings the row the URL's hash names into view: the browser looks for it before the dialog
 * shows. Measured by offsets, which the growing tile's transform does not touch.
 */
function scrollToHash(scroller: HTMLElement) {
  // The rows' ids are plain ASCII, so the hash is compared as written.
  const row = document.getElementById(window.location.hash.slice(1));
  if (!row || !scroller.contains(row)) return;
  let top = 0;
  for (
    let element: HTMLElement | null = row;
    element && element !== scroller;
    element = element.offsetParent as HTMLElement | null
  ) {
    top += element.offsetTop;
  }
  scroller.scrollTo({ top: top - ANCHOR_MARGIN_PX, behavior: 'instant' });
}

interface OpenTileProps {
  id: string;
  title: string;
  /** Beside the title: the Ledger's Period control. */
  control: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

/**
 * A tile grown over the page into its detail: a modal `<dialog>`, so focus and the screen reader
 * stay inside and the Transaction drawer opens above it. Esc, Close or a click on the dimmed page
 * closes it.
 */
export function OpenTile({ id, title, control, onClose, children }: OpenTileProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const isPresent = useIsPresent();
  // While it shrinks back it is closed already.
  const close = () => {
    if (isPresent) onClose();
  };

  useLayoutEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    if (scroller.current) scrollToHash(scroller.current);
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      data-open-tile={id}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-ink backdrop:bg-transparent"
      onCancel={(event) => {
        // The URL closes it, and it shrinks back first.
        event.preventDefault();
        close();
      }}
      onClose={close}
    >
      <motion.div layoutRoot className="fixed inset-0 grid place-items-center p-3 sm:p-8">
        <motion.div
          aria-hidden
          onClick={close}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className={`absolute inset-0 ${BACKDROP_CLASS}`}
        />
        <motion.div
          layoutId={layoutIdOf(id)}
          transition={GROW}
          style={{ borderRadius: TILE_RADIUS }}
          className={`relative ${OPEN_TILE_CLASS}`}
        >
          <motion.div layout="position" transition={GROW} className="flex min-h-0 flex-col">
            <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule px-5 py-3">
              <h2 className={SECTION_TITLE_CLASS}>{title}</h2>
              <button
                type="button"
                onClick={close}
                className={`touch-target ml-auto sm:order-last sm:ml-0 ${GHOST_BUTTON_CLASS}`}
              >
                Close
              </button>
              <div className="sm:ml-auto">{control}</div>
            </header>
            {/* The inset is inside the scroller, or sticky heads would stop short of its top. */}
            <div ref={scroller} className="relative min-h-0 overflow-y-auto overscroll-contain">
              <div className="p-4 sm:p-5">{children}</div>
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </dialog>
  );
}
