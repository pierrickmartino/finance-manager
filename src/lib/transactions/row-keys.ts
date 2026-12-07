import { isPlainKeyPress, LIST_STEP_KEYS, type ListStepKeyEvent } from '@/lib/list-step-keys';

/** What a key does on a list row: move to another row, or tick this one (with Shift, a range). */
export type RowKeyAction = 'next' | 'previous' | 'first' | 'last' | 'tick' | 'tickRange';

/** Keys that move between rows, held with nothing else. */
const MOVES: Readonly<Record<string, RowKeyAction>> = {
  ArrowDown: 'next',
  ArrowUp: 'previous',
  Home: 'first',
  End: 'last',
  [LIST_STEP_KEYS.next]: 'next',
  [LIST_STEP_KEYS.previous]: 'previous',
};

/** The key that ticks a row, as the dock's keys are single letters too. */
export const TICK_KEY = 'x';

/**
 * The action of a key pressed on a row of the Transactions list (its link or its checkbox):
 * ↓/j and ↑/k move to the next or previous row, Home and End to the ends, x ticks the row and
 * Shift+x the rows from the last ticked one. Null for any other key, or one held with Ctrl, ⌘
 * or Alt, which stays the browser's. Enter is the link's own: it opens the row.
 */
export function rowKeyAction(event: ListStepKeyEvent): RowKeyAction | null {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.shiftKey) return event.key.toLowerCase() === TICK_KEY ? 'tickRange' : null;
  if (!isPlainKeyPress(event)) return null;
  if (event.key === TICK_KEY) return 'tick';
  return MOVES[event.key] ?? null;
}
