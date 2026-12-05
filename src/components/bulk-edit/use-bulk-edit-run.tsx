'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useTransition, type ReactNode } from 'react';
import type { BulkChanges } from '@/server/services/transactions/bulk-edit';
import { bulkEditAction, undoBulkEditAction } from './actions';
import { bulkResultMessage, undoResultMessage } from './dock-options';
import type { BulkScope } from './scope';

/** One action, ready to send: the change, and what the result message calls it. */
export interface BulkEdit {
  changes: BulkChanges;
  /** The action in words, e.g. "Set Groceries". */
  label: string;
}

export interface ApplyOptions {
  /** The count the user confirmed, for a whole group or filter; refused if it changed. */
  expectedCount?: number;
  /** Runs once the edit has succeeded (clear the selection, move on). */
  onApplied?: () => void;
}

/** A Bulk edit's run: applying, its result, and undoing it. */
export interface BulkEditRun {
  isPending: boolean;
  /** The last edit's (or undo's) result, '' when there is none. */
  message: string;
  error: string;
  /** Whether the last edit changed something and can still be undone from here. */
  canUndo: boolean;
  apply: (scope: BulkScope, edit: BulkEdit, options?: ApplyOptions) => void;
  undo: () => void;
  /** Forgets the result and the error (and with them the Undo). */
  dismiss: () => void;
}

/**
 * Applies Bulk edits and undoes the last one. A failed edit refreshes the page, so a count
 * that changed under the user (a group that grew) shows its new value before they retry.
 */
export function useBulkEditRun(): BulkEditRun {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [undoBatchId, setUndoBatchId] = useState<string | null>(null);

  const apply = (scope: BulkScope, edit: BulkEdit, options: ApplyOptions = {}): void => {
    setError('');
    startTransition(async () => {
      const result = await bulkEditAction(scope, edit.changes, options.expectedCount);
      if (!result.ok) {
        setError(result.error);
        router.refresh();
        return;
      }
      setMessage(bulkResultMessage(edit.label, result.data));
      setUndoBatchId(result.data.count > 0 ? result.data.batchId : null);
      options.onApplied?.();
    });
  };

  const undo = (): void => {
    if (undoBatchId === null) return;
    setError('');
    startTransition(async () => {
      const result = await undoBulkEditAction(undoBatchId);
      // Undo is offered once, whatever the outcome: a refused undo can't succeed later.
      setUndoBatchId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setMessage(undoResultMessage(result.data.count));
    });
  };

  const dismiss = (): void => {
    setMessage('');
    setError('');
    setUndoBatchId(null);
  };

  return { isPending, message, error, canUndo: undoBatchId !== null, apply, undo, dismiss };
}

const BulkEditRunContext = createContext<BulkEditRun | null>(null);

/**
 * Holds one Bulk edit run above components that remount, so the last result and its Undo stay
 * on screen while the user moves on (the Unclassified page's next group).
 */
export function BulkEditRunProvider({ children }: { children: ReactNode }) {
  const run = useBulkEditRun();
  return <BulkEditRunContext value={run}>{children}</BulkEditRunContext>;
}

/** The provider's run, else one of the component's own. */
export function useSharedBulkEditRun(): BulkEditRun {
  const shared = useContext(BulkEditRunContext);
  const own = useBulkEditRun();
  return shared ?? own;
}
