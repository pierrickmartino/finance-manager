/** Which way a key steps through the Transactions list from a Transaction detail. */
export type ListStep = 'next' | 'previous';

/** The parts of a `KeyboardEvent` that decide a step, so the rule is testable without a DOM. */
export interface ListStepKeyEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
  /** `type` tells a checkbox (no text field) from a text input. */
  target: { tagName?: string; isContentEditable?: boolean; type?: string } | null;
}

/**
 * A DOM key press as the rules here read it. Picked field by field: a KeyboardEvent's fields
 * are getters on its prototype, so spreading the event would lose them.
 */
export function keyPressOf(event: KeyboardEvent): ListStepKeyEvent {
  const { key, ctrlKey, metaKey, altKey, shiftKey, isComposing } = event;
  const target = event.target instanceof HTMLElement ? event.target : null;
  const type = target instanceof HTMLInputElement ? target.type : undefined;
  return {
    key,
    ctrlKey,
    metaKey,
    altKey,
    shiftKey,
    isComposing,
    target: target && {
      tagName: target.tagName,
      isContentEditable: target.isContentEditable,
      type,
    },
  };
}

/** The keys shown as hints on the Previous / Next controls. */
export const LIST_STEP_KEYS: Readonly<Record<ListStep, string>> = { next: 'j', previous: 'k' };

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
/** Inputs that take no typing: a key pressed on one is still a shortcut. */
const UNTYPED_INPUTS = new Set(['checkbox', 'radio']);

function isTypingIn(target: ListStepKeyEvent['target']): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  if (target.tagName === 'INPUT') return !UNTYPED_INPUTS.has(target.type ?? 'text');
  return TYPING_TAGS.has(target.tagName ?? '');
}

/**
 * Whether a key press can be a one-key shortcut: no modifier held, not composing, and not
 * typing in a field, a picker or a select (a checkbox or radio is no field). So a Payee, Tag or
 * note is never cut short, and browser shortcuts stay the browser's.
 */
export function isPlainKeyPress(event: ListStepKeyEvent): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.isComposing) {
    return false;
  }
  return !isTypingIn(event.target);
}

/**
 * Cmd+Enter (Ctrl+Enter off a Mac): apply and move on, from inside a form's field or picker,
 * where plain Enter keeps its own meaning.
 */
export function isApplyAndNextKey(event: Omit<ListStepKeyEvent, 'target'>): boolean {
  return (
    event.key === 'Enter' &&
    (event.metaKey || event.ctrlKey) &&
    !event.altKey &&
    !event.shiftKey &&
    !event.isComposing
  );
}

/**
 * `j` steps to the next item of a list and `k` to the previous one (spec #152, stories 8-11):
 * a Transaction from its detail, a group on the Unclassified page. Only on a plain key press
 * (`isPlainKeyPress`).
 */
export function listStepFor(event: ListStepKeyEvent): ListStep | null {
  if (!isPlainKeyPress(event)) return null;
  if (event.key === LIST_STEP_KEYS.next) return 'next';
  if (event.key === LIST_STEP_KEYS.previous) return 'previous';
  return null;
}
