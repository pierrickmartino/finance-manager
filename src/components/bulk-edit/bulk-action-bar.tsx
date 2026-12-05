'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { FieldError } from '@/components/form';
import {
  CARD_CLASS,
  GHOST_BUTTON_CLASS,
  KEY_HINT_CLASS,
  LINK_BUTTON_CLASS,
  SMALL_BUTTON_CLASS,
} from '@/components/surface';
import { isPlainKeyPress, keyPressOf } from '@/lib/list-step-keys';
import type { CategoryGroup } from '@/server/services/categories';
import type { Tag } from '@/server/services/tags';
import { ActionPanel, type ActionKind } from './bar-panels';
import type { BulkScope } from './scope';
import { useSharedBulkEditRun, type BulkEdit, type BulkEditRun } from './use-bulk-edit-run';

/** What the bar's pickers offer, as the page loads it. */
export interface BulkEditLists {
  /** For Set Category. */
  groups: CategoryGroup[];
  /** Existing Payees offered by Set Payee (a new name is accepted too). */
  payeeNames: string[];
  /** Existing Tags offered by Add Tag (a new name is accepted too). */
  tags: Pick<Tag, 'id' | 'name'>[];
}

export interface BulkActionBarProps extends BulkEditLists {
  /** The Transactions an action applies to. */
  scope: BulkScope;
  /** How many Transactions the scope holds ("n selected"); the bar hides at 0. */
  count: number;
  /**
   * Whether the scope is a whole group, not ticked rows: its count is then sent with the edit,
   * which is refused if the group holds another number by the time it applies.
   */
  isWholeScope: boolean;
  /** The Tags Remove Tag offers: those on the selected Transactions. */
  removableTags: BulkEditLists['tags'];
  /** Empties the selection: on Clear selection, and after an edit succeeds. */
  onClear: () => void;
  /** Selects the whole scope: the `c` key with nothing selected does it first. */
  onSelectAll: () => void;
  /** Where "Apply and go to next group" goes; null for the last group. */
  nextHref: string | null;
}

/** The `c` key opens Set Category, selecting the whole group first if nothing is selected. */
export const CATEGORY_KEY = 'c';

const ACTIONS: { kind: ActionKind; label: string; key?: string }[] = [
  { kind: 'category', label: 'Set Category', key: CATEGORY_KEY },
  { kind: 'payee', label: 'Set Payee' },
  { kind: 'addTag', label: 'Add Tag' },
  { kind: 'removeTag', label: 'Remove Tag' },
];

/**
 * The Bulk edit action bar: while Transactions are selected, "n selected", Set Category,
 * Set Payee, Add Tag, Remove Tag and Clear selection. Each action applies as one Bulk edit once
 * its Apply, which names the count, is pressed; it reports what it changed (and what it left
 * out) with an Undo, then clears the selection. Under a `BulkEditRunProvider` the report and its
 * Undo outlive the bar, so they stay after "Apply and go to next group". Above the list from
 * `lg` up; below, it sticks to the bottom of the screen. Its parent is a flex column.
 */
export function BulkActionBar({
  scope,
  count,
  isWholeScope,
  groups,
  payeeNames,
  tags,
  removableTags,
  onClear,
  onSelectAll,
  nextHref,
}: BulkActionBarProps) {
  const panelId = useId();
  const router = useRouter();
  const run = useSharedBulkEditRun();
  const [open, setOpen] = useState<ActionKind | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const triggers = useRef<Partial<Record<ActionKind, HTMLButtonElement | null>>>({});

  const apply = (edit: BulkEdit, andNext: boolean): void => {
    run.apply(scope, edit, {
      expectedCount: isWholeScope ? count : undefined,
      onApplied: () => {
        setOpen(null);
        onClear();
        if (andNext && nextHref) router.push(nextHref);
      },
    });
  };

  const close = (): void => {
    if (open) triggers.current[open]?.focus();
    setOpen(null);
  };

  const clear = (): void => {
    setOpen(null);
    onClear();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || run.isPending || event.key !== CATEGORY_KEY) return;
      if (!isPlainKeyPress(keyPressOf(event))) return;
      event.preventDefault();
      if (count === 0) onSelectAll();
      setOpen('category');
      setFocusRequest((request) => request + 1);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [count, onSelectAll, run.isPending]);

  const isShown = count > 0 || run.message !== '' || run.error !== '';

  return (
    <section
      aria-label="Bulk edit"
      aria-busy={run.isPending}
      className={`${CARD_CLASS} sticky bottom-0 z-10 order-last flex-col gap-3 p-3 lg:static lg:order-first ${isShown ? 'flex' : 'hidden'}`}
    >
      {count > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-sm font-medium tabular-nums">{count} selected</span>
          {ACTIONS.map(({ kind, label, key }) => (
            <button
              key={kind}
              ref={(element) => {
                triggers.current[kind] = element;
              }}
              type="button"
              aria-expanded={open === kind}
              aria-controls={open === kind ? panelId : undefined}
              aria-keyshortcuts={key}
              onClick={() => setOpen(open === kind ? null : kind)}
              className={`${SMALL_BUTTON_CLASS} inline-flex items-center gap-1.5 ${open === kind ? 'bg-accent-tint' : ''}`}
            >
              {label}
              {key && (
                <kbd aria-hidden="true" className={KEY_HINT_CLASS}>
                  {key}
                </kbd>
              )}
            </button>
          ))}
          <button type="button" onClick={clear} className={`${GHOST_BUTTON_CLASS} ml-auto`}>
            Clear selection
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-end">
          <button type="button" onClick={run.dismiss} className={GHOST_BUTTON_CLASS}>
            Dismiss
          </button>
        </div>
      )}
      {count > 0 && open && (
        <div
          id={panelId}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              close();
            }
          }}
        >
          <ActionPanel
            kind={open}
            count={count}
            groups={groups}
            payeeNames={payeeNames}
            tags={tags}
            removableTags={removableTags}
            isPending={run.isPending}
            hasNext={nextHref !== null}
            focusRequest={focusRequest}
            onApply={apply}
          />
        </div>
      )}
      <BulkEditResult run={run} />
    </section>
  );
}

/** The last edit's report with its Undo, and any error. */
function BulkEditResult({ run }: { run: BulkEditRun }) {
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 empty:hidden">
        <p role="status" className="text-sm text-muted empty:hidden">
          {run.isPending ? 'Applying…' : run.message}
        </p>
        {run.canUndo && !run.isPending && (
          <button type="button" onClick={run.undo} className={`${LINK_BUTTON_CLASS} text-sm`}>
            Undo
          </button>
        )}
      </div>
      {run.error && <FieldError message={run.error} />}
    </>
  );
}
