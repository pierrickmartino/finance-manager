'use client';

import { addTransitionType, startTransition, useState, type DragEvent } from 'react';
import type { ActionResult } from '@/server/actions';
import { moved } from './view';

export type ReorderAction = (ids: string[]) => Promise<ActionResult<unknown>>;

export interface RuleOrder {
  /** Rule ids in run order, as shown (updated before the save finishes). */
  order: string[];
  /** The Rule being dragged, if any. */
  dragged: string | null;
  error: string | null;
  isPending: boolean;
  moveBy: (id: string, delta: -1 | 1) => void;
  /** Props for the drag handle of Rule `id`. */
  handleProps: (id: string) => {
    draggable: true;
    onDragStart: (event: DragEvent) => void;
    onDragEnd: () => void;
  };
  /** Props for the drop target of Rule `id`: a dropped Rule takes its place. */
  dropProps: (id: string) => {
    onDragOver: (event: DragEvent) => void;
    onDrop: (event: DragEvent) => void;
  };
}

/** The transition type of a change to the run order: the moved Rules glide (`RuleRow`). */
export const RULE_REORDER = 'rule-reorder';

/** Shows `next` as the run order in a transition of its own, so the list's Rules glide there. */
function showOrder(setOrder: (order: string[]) => void, next: string[]): void {
  startTransition(() => {
    addTransitionType(RULE_REORDER);
    setOrder(next);
  });
}

/**
 * The run order (spec 75), with drag-and-drop and move buttons. Each move shows at once and
 * saves the whole order; a failed save puts the previous order back and shows the error.
 *
 * A move is a transition of its own, so the Rules glide to their new places. The save is not
 * one: React holds a transition's updates back while an async one is running, so a second move
 * made during a save would wait for it. It counts its saves in flight itself.
 */
export function useRuleOrder(initial: readonly string[], reorder: ReorderAction): RuleOrder {
  const [order, setOrder] = useState(() => [...initial]);
  const [dragged, setDragged] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savesInFlight, setSavesInFlight] = useState(0);

  const save = async (next: string[]) => {
    const previous = order;
    showOrder(setOrder, next);
    setError(null);
    setSavesInFlight((count) => count + 1);
    try {
      const result = await reorder(next);
      if (!result.ok) {
        showOrder(setOrder, previous);
        setError(result.error);
      }
    } catch {
      showOrder(setOrder, previous);
      setError('The new order could not be saved.');
    } finally {
      setSavesInFlight((count) => count - 1);
    }
  };

  return {
    order,
    dragged,
    error,
    isPending: savesInFlight > 0,
    moveBy: (id, delta) => {
      const target = order[order.indexOf(id) + delta];
      if (target) void save(moved(order, id, target));
    },
    handleProps: (id) => ({
      draggable: true,
      onDragStart: (event) => {
        event.dataTransfer.setData('text/plain', id);
        event.dataTransfer.effectAllowed = 'move';
        setDragged(id);
      },
      onDragEnd: () => setDragged(null),
    }),
    dropProps: (id) => ({
      onDragOver: (event) => event.preventDefault(),
      onDrop: (event) => {
        event.preventDefault();
        const from = dragged ?? event.dataTransfer.getData('text/plain');
        setDragged(null);
        if (from && from !== id && order.includes(from)) void save(moved(order, from, id));
      },
    }),
  };
}
