'use client';

import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { CategoryField } from '@/components/category-field';
import { FieldError, SubmitButton } from '@/components/form';
import { useModKeyLabel } from '@/components/mod-key';
import { KEY_HINT_CLASS, SECONDARY_BUTTON_CLASS, SMALL_BUTTON_CLASS } from '@/components/surface';
import { useGuardedPush, useUnsavedDraft } from '@/components/unsaved-changes';
import { isApplyAndNextKey } from '@/lib/list-step-keys';
import type { OfferedSuggestion } from './suggestion';
import { MAX_NOTES_LENGTH } from '@/lib/classification';
import type { ActionResult } from '@/server/actions';
import type { CategoryGroup } from '@/server/services/categories';
import type { TrancheChoice } from '@/server/services/mortgages';
import type { Classification } from '@/server/services/transactions';
import { TrancheSelect } from './tranche-field';
import { trancheField } from './tranche-naming';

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
  /** The next Transaction of the list it was opened from; null at its end or without a list. */
  nextHref?: string | null;
  /** A Payee and Category to fill in with one click; null for none. */
  suggestion?: OfferedSuggestion | null;
  /** The Account the Transaction is on. */
  accountId: string;
  /**
   * The Tranches it may name: as Mortgage interest, or the one it repays when on their loan
   * Account; none hides the field.
   */
  tranches?: readonly TrancheChoice[];
}

/** The fields a save writes; the rest of the form only describes them. */
const FIELDS = ['payee', 'categoryId', 'trancheId', 'tags', 'notes'] as const;

type FieldValues = Record<(typeof FIELDS)[number], string>;

/**
 * The saved classification as its fields show it: their default values. Notes are saved as a
 * form submits them, with CRLF line breaks, which a textarea's value reads as LF.
 */
function savedValuesOf(classification: Classification): FieldValues {
  return {
    payee: classification.payee?.name ?? '',
    categoryId: classification.category?.id ?? '',
    trancheId: classification.tranche?.id ?? '',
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

/** `draftOf`, with the Category just picked: its hidden field takes it on the next render. */
function draftWithCategory(form: HTMLFormElement, categoryId: string): string {
  const fields = JSON.parse(draftOf(form)) as string[];
  fields[FIELDS.indexOf('categoryId')] = categoryId;
  return JSON.stringify(fields);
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
  nextHref = null,
  suggestion = null,
  accountId,
  tranches = [],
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
  const formRef = useRef<HTMLFormElement>(null);
  const categoryId = useId();
  const trancheFieldId = useId();
  const payeeField = useRef<HTMLInputElement>(null);
  // The Category field starts from this; using a suggestion sets it and mounts the field anew.
  const [category, setCategory] = useState({ value: saved.categoryId, version: 0 });
  const namingField = trancheField(groups, category.value, accountId, tranches);
  const [isSuggestionUsed, setIsSuggestionUsed] = useState(false);
  const applySuggestion = (offer: OfferedSuggestion): void => {
    const form = formRef.current;
    if (!form) return;
    if (offer.payeeName && payeeField.current) payeeField.current.value = offer.payeeName;
    const categoryId = offer.category?.id ?? category.value;
    if (offer.category) setCategory({ value: categoryId, version: category.version + 1 });
    setDraft(draftWithCategory(form, categoryId));
    setIsSuggestionUsed(true);
  };
  const mod = useModKeyLabel();
  const goTo = useGuardedPush();
  const saveAndNext = useRef<HTMLButtonElement>(null);
  // Where a pending "Save and next" goes once its save succeeds; null for a plain save.
  const afterSave = useRef<string | null>(null);

  useEffect(() => {
    const href = afterSave.current;
    if (!state) return;
    afterSave.current = null;
    if (state.ok && href) goTo(href);
  }, [state, goTo]);

  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>): void => {
    if (!nextHref || !isApplyAndNextKey(event)) return;
    event.preventDefault();
    if (!isPending) event.currentTarget.requestSubmit(saveAndNext.current);
  };

  return (
    <form
      ref={formRef}
      aria-label="Classification"
      onChange={(event) => setDraft(draftOf(event.currentTarget))}
      // Submitted by hand so a rejected form keeps what was typed (React resets action forms).
      onKeyDown={onKeyDown}
      onSubmit={(event) => {
        event.preventDefault();
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        afterSave.current = submitter === saveAndNext.current ? nextHref : null;
        const formData = new FormData(event.currentTarget);
        markSubmitted();
        startTransition(() => formAction(formData));
      }}
      className="flex max-w-xl flex-col gap-3"
    >
      {suggestion && !isSuggestionUsed && (
        <SuggestionLine offer={suggestion} onUse={() => applySuggestion(suggestion)} />
      )}
      <label className="flex flex-col gap-1 text-sm font-medium">
        <span>Payee {isLocked('payee')}</span>
        <input
          ref={payeeField}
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
      <div className="flex flex-col gap-1 text-sm font-medium">
        <label htmlFor={categoryId}>Category {isLocked('category')}</label>
        <CategoryField
          // The dock's searchable picker, so setting a Category is one control everywhere.
          key={category.version}
          id={categoryId}
          name="categoryId"
          groups={groups}
          defaultValue={category.value}
          // A split Transaction's Split lines hold its Categories (ADR-0004).
          disabledLabel={splitCount > 0 ? `Split (${splitCount})` : null}
          onPick={(picked) => {
            setCategory({ value: picked, version: category.version });
            if (formRef.current) setDraft(draftWithCategory(formRef.current, picked));
          }}
        />
        {splitCount > 0 && (
          <span className="text-xs font-normal text-muted">
            Edit or remove the Split above to change the Categories.
          </span>
        )}
      </div>
      {splitCount === 0 && namingField && (
        // Mortgage interest names the Tranche it pays interest for; a repayment, the one it repays.
        <div className="flex flex-col gap-1 text-sm font-medium">
          <label htmlFor={trancheFieldId}>{namingField.label}</label>
          <TrancheSelect
            id={trancheFieldId}
            name="trancheId"
            tranches={namingField.tranches}
            defaultValue={saved.trancheId}
          />
        </div>
      )}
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
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton isPending={isPending}>Save classification</SubmitButton>
        {nextHref && (
          // Classifying a list one by one: save, then straight on to the next Transaction.
          <button
            ref={saveAndNext}
            type="submit"
            disabled={isPending}
            aria-keyshortcuts="Meta+Enter Control+Enter"
            className={`${SECONDARY_BUTTON_CLASS} inline-flex items-center gap-1.5`}
          >
            Save and next
            <kbd aria-hidden="true" className={`${KEY_HINT_CLASS} pointer-coarse:hidden`}>
              {mod} ↵
            </kbd>
          </button>
        )}
        {state?.ok && <span className="text-sm text-muted">Saved.</span>}
      </div>
      {state && !state.ok && <FieldError message={state.error} />}
    </form>
  );
}

interface SuggestionLineProps {
  offer: OfferedSuggestion;
  onUse: () => void;
}

/**
 * What to fill in, said once above the fields, and Use, which fills them (F13). Nothing is
 * saved until the form is: the suggestion is a draft like any typed value.
 */
function SuggestionLine({ offer, onUse }: SuggestionLineProps) {
  const parts = [offer.payeeName, offer.category?.name].filter(Boolean).join(' · ');
  const source =
    offer.source === 'history' ? 'As similar Transactions were classified' : 'From the bank’s name';
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md bg-accent-tint px-3 py-2 text-sm">
      <p className="min-w-0 flex-1">
        <span className="block text-xs text-ink-soft">{source}</span>
        <span className="font-medium break-words text-accent-ink">{parts}</span>
      </p>
      <button
        type="button"
        onClick={onUse}
        aria-label={`Use ${parts}`}
        className={`${SMALL_BUTTON_CLASS} touch-target`}
      >
        Use
      </button>
    </div>
  );
}
