'use client';

import { Icon } from '@/components/app-shell/icon';
import { useEffect, useRef, useState } from 'react';
import {
  DOCK_BUTTON_CLASS,
  DOCK_CLASS,
  POPOVER_CLASS,
  PRIMARY_BUTTON_CLASS,
  TEXT_LINK_CLASS,
  GHOST_BUTTON_CLASS,
} from '@/components/surface';
import { transactionCountLabel } from '@/lib/text';
import type { BulkEditLists } from './bulk-action-bar';
import { CategoryPicker, PayeePicker, TagPicker, type DockEdit } from './dock-pickers';
import type { BulkScope } from './scope';
import { useBulkEditRun } from './use-bulk-edit-run';

type PickerKind = 'category' | 'payee' | 'tags';

/** The dock's actions, each with the key that opens it while Transactions are selected. */
const ACTIONS: { kind: PickerKind; label: string; dialog: string; key: string }[] = [
  { kind: 'category', label: 'Category', dialog: 'Set Category', key: 'c' },
  { kind: 'payee', label: 'Payee', dialog: 'Set Payee', key: 'p' },
  { kind: 'tags', label: 'Tags', dialog: 'Add or remove Tags', key: 't' },
];

/** Widening a whole ticked page to every Transaction its filter matches, or back. */
export interface DockWiden {
  /** Transactions the filter matches, on every page. */
  total: number;
  /** Whether the selection is the whole filter rather than this page. */
  isAll: boolean;
  onChange: (isAll: boolean) => void;
}

export interface BulkActionDockProps extends BulkEditLists {
  /** The Transactions an action applies to. */
  scope: BulkScope;
  /** How many Transactions the scope holds ("n selected"); the dock hides at 0. */
  count: number;
  /** What the selection adds up to, per currency, in words; blank to show none. */
  sum?: string;
  /** Each ticked Transaction's Tags; null when the selection reaches beyond the page. */
  selectedTags: { id: string; name: string }[][] | null;
  /** Offered once the whole page is ticked and the filter matches more; null otherwise. */
  widen: DockWiden | null;
  /** Empties the selection: on Clear selection, and after an edit succeeds. */
  onClear: () => void;
}

/** Whether a key press belongs to a text field (a checkbox is no text field). */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return !['checkbox', 'radio'].includes(target.type);
  return target.isContentEditable || ['TEXTAREA', 'SELECT'].includes(target.tagName);
}

/**
 * The Bulk edit dock: while Transactions are selected, a dark toolbar floats over the bottom of
 * the screen with "n selected" and what they add up to, Select all N matching this filter, Category, Payee and Tags.
 * Each action opens a searchable picker above the dock that applies on one click, as one Bulk
 * edit, then clears the selection and reports what changed, with an Undo. An edit of every
 * Transaction the filter matches first asks to confirm, naming how many it changes, and is
 * refused if the filter matches another number by then. Keys: c, p and t open the pickers;
 * Escape closes a picker or the confirmation, or else clears the selection. Its result stays
 * until dismissed or the next selection.
 */
export function BulkActionDock({
  scope,
  count,
  sum = '',
  selectedTags,
  widen,
  groups,
  payeeNames,
  tags,
  onClear,
}: BulkActionDockProps) {
  const [open, setOpen] = useState<PickerKind | null>(null);
  const [toConfirm, setToConfirm] = useState<DockEdit | null>(null);
  const run = useBulkEditRun();
  const { isPending, message, error } = run;
  const isWholeFilter = 'filter' in scope;
  // Only an edit of the whole filter asks first; narrowing the selection drops the question.
  const confirming = isWholeFilter ? toConfirm : null;
  const dockRef = useRef<HTMLDivElement>(null);
  const triggers = useRef<Partial<Record<PickerKind, HTMLButtonElement | null>>>({});
  const isSelecting = count > 0;

  const close = (): void => {
    if (open) triggers.current[open]?.focus();
    setOpen(null);
  };

  const clear = (): void => {
    setOpen(null);
    setToConfirm(null);
    run.dismiss();
    onClear();
  };

  const commit = (edit: DockEdit): void => {
    setToConfirm(null);
    run.apply(scope, edit, {
      expectedCount: isWholeFilter ? count : undefined,
      onApplied: onClear,
    });
  };

  const apply = (edit: DockEdit): void => {
    setOpen(null);
    if (isWholeFilter) setToConfirm(edit);
    else commit(edit);
  };

  // A new selection replaces the last result (adjusted while rendering, not in an effect).
  const [wasSelecting, setWasSelecting] = useState(isSelecting);
  if (isSelecting !== wasSelecting) {
    setWasSelecting(isSelecting);
    if (isSelecting) run.dismiss();
  }

  useEffect(() => {
    if (!isSelecting) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        if (confirming) setToConfirm(null);
        else if (open) close();
        else if (!isTyping(event.target)) clear();
        return;
      }
      const action = ACTIONS.find(({ key }) => key === event.key);
      if (!action || isTyping(event.target) || isPending || confirming) return;
      event.preventDefault();
      setOpen(action.kind);
    };
    const onPointerDown = (event: PointerEvent): void => {
      if (open && !dockRef.current?.contains(event.target as Node)) setOpen(null);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  });

  const isShown = isSelecting || message !== '' || error !== '';
  const openAction = ACTIONS.find(({ kind }) => kind === open);

  return (
    <section
      aria-label="Bulk edit"
      aria-busy={isPending}
      className={`pointer-events-none fixed inset-x-0 bottom-4 z-40 flex-col items-center gap-2 px-4 ${isShown ? 'flex' : 'hidden'}`}
    >
      {error && (
        <p role="alert" className={`${POPOVER_CLASS} pointer-events-auto px-3 text-negative`}>
          {error}
        </p>
      )}
      <div
        className={`${DOCK_CLASS} pointer-events-auto items-center gap-3 px-3 ${message && !isSelecting ? 'flex' : 'hidden'}`}
      >
        <p role="status">{message}</p>
        {run.canUndo && (
          <button
            type="button"
            onClick={run.undo}
            className={`${DOCK_BUTTON_CLASS} px-2 text-accent-ink ${TEXT_LINK_CLASS}`}
          >
            Undo
          </button>
        )}
        <button
          type="button"
          onClick={run.dismiss}
          aria-label="Dismiss"
          className={DOCK_BUTTON_CLASS}
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>
      {isSelecting && (
        <div ref={dockRef} className="pointer-events-auto relative max-w-full">
          {confirming && (
            <ConfirmAll
              edit={confirming}
              count={count}
              onConfirm={() => commit(confirming)}
              onCancel={() => setToConfirm(null)}
            />
          )}
          {openAction && (
            <div
              id={`bulk-dock-${openAction.kind}`}
              role="dialog"
              aria-label={openAction.dialog}
              className={`${POPOVER_CLASS} absolute bottom-full left-1/2 mb-2 flex w-[min(18rem,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-2`}
            >
              {openAction.kind === 'category' && <CategoryPicker groups={groups} onApply={apply} />}
              {openAction.kind === 'payee' && (
                <PayeePicker payeeNames={payeeNames} onApply={apply} />
              )}
              {openAction.kind === 'tags' && (
                <TagPicker tags={tags} selectedTags={selectedTags} onApply={apply} />
              )}
            </div>
          )}
          <div className={`${DOCK_CLASS} flex flex-wrap items-center justify-center gap-1`}>
            <button
              type="button"
              onClick={clear}
              aria-label="Clear selection"
              className={`${DOCK_BUTTON_CLASS} px-2 text-ink-soft hover:text-ink`}
            >
              <Icon name="close" className="size-4" />
            </button>
            <span className="pr-2 font-medium tabular-nums">
              {isPending ? 'Applying…' : `${count} selected`}
              {/* The sum beside the count, so a selection can be checked against a statement. */}
              {!isPending && sum && <span className="ml-2 font-normal text-ink-soft">{sum}</span>}
            </span>
            {widen && (
              <button
                type="button"
                onClick={() => widen.onChange(!widen.isAll)}
                className={`${DOCK_BUTTON_CLASS} px-2 text-xs text-accent-ink ${TEXT_LINK_CLASS}`}
              >
                {widen.isAll
                  ? 'Select only this page'
                  : `Select all ${widen.total} matching this filter`}
              </button>
            )}
            <span aria-hidden className="mx-1 hidden h-5 w-px bg-rule-strong sm:block" />
            {ACTIONS.map(({ kind, label, key }) => (
              <button
                key={kind}
                ref={(element) => {
                  triggers.current[kind] = element;
                }}
                type="button"
                disabled={isPending}
                aria-haspopup="dialog"
                aria-expanded={open === kind}
                aria-controls={open === kind ? `bulk-dock-${kind}` : undefined}
                aria-keyshortcuts={key}
                onClick={() => setOpen(open === kind ? null : kind)}
                className={DOCK_BUTTON_CLASS}
              >
                {label}
                <span
                  aria-hidden
                  className="hidden rounded border border-rule-strong px-1 font-mono text-xs leading-4 text-muted sm:inline"
                >
                  {key}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

interface ConfirmAllProps {
  edit: DockEdit;
  count: number;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * The question an edit of every Transaction the filter matches asks before it commits, naming
 * the count, e.g. "Set Groceries on all 120 Transactions matching this filter?".
 */
function ConfirmAll({ edit, count, onConfirm, onCancel }: ConfirmAllProps) {
  return (
    <div
      role="alertdialog"
      aria-label="Confirm Bulk edit"
      aria-describedby="bulk-dock-confirm-text"
      className={`${POPOVER_CLASS} absolute bottom-full left-1/2 mb-2 flex w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-3`}
    >
      <p id="bulk-dock-confirm-text" className="text-sm">
        {edit.label} on all {transactionCountLabel(count)} matching this filter?
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className={GHOST_BUTTON_CLASS}>
          Cancel
        </button>
        <button type="button" autoFocus onClick={onConfirm} className={PRIMARY_BUTTON_CLASS}>
          Apply to {transactionCountLabel(count)}
        </button>
      </div>
    </div>
  );
}
