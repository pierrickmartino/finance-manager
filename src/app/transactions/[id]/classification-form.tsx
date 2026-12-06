'use client';

import { startTransition, useActionState, useState } from 'react';
import { FieldError, SubmitButton } from '@/components/form';
import { useUnsavedDraft } from '@/components/unsaved-changes';
import { MAX_NOTES_LENGTH } from '@/lib/classification';
import type { ActionResult } from '@/server/actions';
import type { CategoryGroup } from '@/server/services/categories';
import type { Classification } from '@/server/services/transactions';

const INPUT = 'rounded-md border border-rule-strong bg-surface px-3 py-1.5 text-sm';

interface ClassificationFormProps {
  classification: Classification;
  groups: CategoryGroup[];
  payeeNames: string[];
  tagNames: string[];
  action: (
    previous: ActionResult<unknown> | null,
    formData: FormData,
  ) => Promise<ActionResult<unknown>>;
}

/** The fields a save writes; the rest of the form only describes them. */
const FIELDS = ['payee', 'categoryId', 'tags', 'notes'] as const;

type FieldValues = Record<(typeof FIELDS)[number], string>;

/**
 * The saved classification as its fields show it: their default values. Notes are saved as a
 * form submits them, with CRLF line breaks, which a textarea's value reads as LF.
 */
function savedValuesOf(classification: Classification): FieldValues {
  return {
    payee: classification.payee?.name ?? '',
    categoryId: classification.category?.id ?? '',
    tags: classification.tags.map((tag) => tag.name).join(', '),
    notes: (classification.notes ?? '').replace(/\r\n?/g, '\n'),
  };
}

/**
 * What the form holds now, read from its fields (disabled ones too, so a Category that a Split
 * disables still compares), to tell whether it differs from what was last saved.
 */
function draftOf(form: HTMLFormElement): string {
  return serialise((name) => {
    const field = form.elements.namedItem(name);
    return field && 'value' in field ? field.value : '';
  });
}

/** The fields' values in `FIELDS` order, as one comparable string. */
function serialise(valueOf: (name: (typeof FIELDS)[number]) => string): string {
  return JSON.stringify(FIELDS.map(valueOf));
}

const LOCKED = <span className="text-xs font-normal text-warning">locked</span>;

/** Payee, Category, Tags and notes of one Transaction (spec 63). Saving locks what changed. */
export function ClassificationForm({
  classification,
  groups,
  payeeNames,
  tagNames,
  action,
}: ClassificationFormProps) {
  const [state, formAction, isPending] = useActionState(action, null);
  const saved = savedValuesOf(classification);
  /**
   * What the form holds: its saved values at first, then its fields as read on every change.
   * Not read from the fields after mounting: React holds effects back while the detail's morph
   * runs, and a note typed meanwhile would then count as saved.
   */
  const [draft, setDraft] = useState(() => serialise((name) => saved[name]));
  const markSubmitted = useUnsavedDraft('classification', draft, state);
  const locked = new Set(classification.lockedFields);
  const isLocked = (field: Classification['lockedFields'][number]) => locked.has(field) && LOCKED;
  const splitCount = classification.splitLines.length;

  return (
    <form
      aria-label="Classification"
      onChange={(event) => setDraft(draftOf(event.currentTarget))}
      // Submitted by hand so a rejected form keeps what was typed (React resets action forms).
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        markSubmitted();
        startTransition(() => formAction(formData));
      }}
      className="flex max-w-xl flex-col gap-3"
    >
      <label className="flex flex-col gap-1 text-sm font-medium">
        <span>Payee {isLocked('payee')}</span>
        <input
          name="payee"
          list="payee-names"
          defaultValue={saved.payee}
          maxLength={100}
          autoComplete="off"
          className={INPUT}
        />
        <datalist id="payee-names">
          {payeeNames.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        <span>Category {isLocked('category')}</span>
        <select
          name="categoryId"
          defaultValue={saved.categoryId}
          // A split Transaction's Split lines hold its Categories (ADR-0004); a disabled field
          // is not submitted, so saving leaves the Category alone.
          disabled={splitCount > 0}
          className={`${INPUT} disabled:opacity-60`}
        >
          <option value="">{splitCount > 0 ? `Split (${splitCount})` : 'Unclassified'}</option>
          {groups.map((group) => (
            <optgroup key={group.id} label={group.name}>
              {group.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {splitCount > 0 && (
          <span className="text-xs font-normal text-muted">
            Edit or remove the Split above to change the Categories.
          </span>
        )}
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        <span>Tags {isLocked('tags')}</span>
        <input
          name="tags"
          defaultValue={saved.tags}
          placeholder={tagNames.slice(0, 3).join(', ') || 'Vacation 2024, Family'}
          autoComplete="off"
          className={INPUT}
        />
        <span className="text-xs font-normal text-muted">Separate Tags with commas.</span>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        <span>Notes {isLocked('notes')}</span>
        <textarea
          name="notes"
          rows={3}
          maxLength={MAX_NOTES_LENGTH}
          defaultValue={saved.notes}
          className={INPUT}
        />
      </label>
      <div className="flex items-center gap-3">
        <SubmitButton isPending={isPending}>Save classification</SubmitButton>
        {state?.ok && <span className="text-sm text-muted">Saved.</span>}
      </div>
      {state && !state.ok && <FieldError message={state.error} />}
    </form>
  );
}
