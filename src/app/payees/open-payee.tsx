'use client';

import { motion, useIsPresent } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { TILE_RADIUS } from '@/components/surface';
import { barsLayoutId, tileLayoutId } from './motion';

/** By when the tile has grown: its Edit Payee menu may then reach past its foot. */
const GROWN_MS = 500;
/** What handles its own Escape before the open Payee does. */
const OPEN_LAYER_SELECTOR = 'details[open], dialog[open], [role="dialog"], [role="listbox"]';

/** A Payee's tile grown into its detail, in the map's place. Escape closes it. */
export function OpenPayee({
  payeeId,
  onClose,
  children,
}: {
  payeeId: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const isPresent = useIsPresent();
  const [isGrown, setIsGrown] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsGrown(true), GROWN_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!isPresent) return;
    // Captured, so an open menu is still open when it is looked for.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (document.querySelector(OPEN_LAYER_SELECTOR)) return;
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isPresent, onClose]);

  return (
    <motion.div
      layoutId={tileLayoutId(payeeId)}
      data-open-payee={payeeId}
      // Closed already while it shrinks back.
      inert={!isPresent}
      aria-hidden={!isPresent}
      style={{ borderRadius: TILE_RADIUS }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      // As it shrinks back it steps over the map, which has its place again.
      className={`z-10 border border-rule-strong bg-surface ${isPresent ? 'relative' : 'absolute inset-x-0 top-0'} ${isGrown && isPresent ? '' : 'overflow-hidden'}`}
    >
      <motion.div layout="position">{children}</motion.div>
    </motion.div>
  );
}

/** The detail's chart, which the tile's own bars grow into. */
export function GrownBars({ payeeId, children }: { payeeId: string; children: ReactNode }) {
  return (
    <motion.div layoutId={barsLayoutId(payeeId)} data-pane-part="chart">
      {children}
    </motion.div>
  );
}
