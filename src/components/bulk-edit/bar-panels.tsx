'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { FIELD_LABEL_CLASS } from '@/components/form';
import { useModKeyLabel } from '@/components/mod-key';
import { INPUT_CLASS } from '@/components/named-list';
import { KEY_HINT_CLASS, PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from '@/components/surface';
import { isApplyAndNextKey } from '@/lib/list-step-keys';
import { transactionCountLabel } from '@/lib/text';
import type { CategoryGroup } from '@/server/services/categories';
import { MAX_PAYEE_NAME_LENGTH } from '@/server/services/payees/model';
import type { BulkEditLists } from './bulk-action-bar';
import type { BulkEdit } from './use-bulk-edit-run';

export type ActionKind = 'category' | 'payee' | 'addTag' | 'removeTag';

export interface PanelProps extends BulkEditLists {
  removableTags: BulkEditLists['tags'];
  /** The Transactions the edit will change, named on Apply before it commits. */
  count: number;
  isPending: boolean;
  /** Whether "Apply and go to next group" is offered (and Cmd/Ctrl+Enter takes it). */
  hasNext: boolean;
  /** Bumped to focus the panel's picker again (the `c` key while it is open). */
  focusRequest: number;
  onApply: (edit: BulkEdit, andNext: boolean) => void;
}

/** The open action's picker and its Apply buttons; each opens blank. */
export function ActionPanel({ kind, ...props }: PanelProps & { kind: ActionKind }) {
  switch (kind) {
    case 'category':
      return <CategoryPanel {...props} />;
    case 'payee':
      return <PayeePanel {...props} />;
    case 'addTag':
      return <AddTagPanel {...props} />;
    case 'removeTag':
      return <RemoveTagPanel {...props} />;
  }
}

interface PanelFormProps extends Pick<PanelProps, 'count' | 'isPending' | 'hasNext' | 'onApply'> {
  /** The edit to apply, or null while nothing is picked. */
  edit: BulkEdit | null;
  children: ReactNode;
}

/**
 * The picker, then Apply naming how many Transactions it changes (so "all 120" is seen before
 * it commits) and, with a next group, "Apply and go to next group" on Cmd/Ctrl+Enter, which
 * works from inside the picker, where plain Enter keeps its own meaning.
 */
function PanelForm({ count, isPending, hasNext, onApply, edit, children }: PanelFormProps) {
  const mod = useModKeyLabel();
  const canApply = !isPending && edit !== null;
  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (edit && !isPending) onApply(edit, false);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>): void => {
    if (!isApplyAndNextKey(event)) return;
    event.preventDefault();
    if (edit && !isPending) onApply(edit, hasNext);
  };
  return (
    <form onSubmit={onSubmit} onKeyDown={onKeyDown} className="flex flex-wrap items-end gap-2">
      {children}
      <button type="submit" disabled={!canApply} className={PRIMARY_BUTTON_CLASS}>
        Apply to {transactionCountLabel(count)}
      </button>
      {hasNext && (
        <button
          type="button"
          disabled={!canApply}
          onClick={() => edit && onApply(edit, true)}
          aria-keyshortcuts="Meta+Enter Control+Enter"
          className={`${SECONDARY_BUTTON_CLASS} inline-flex items-center gap-1.5`}
        >
          Apply and go to next group
          <kbd aria-hidden="true" className={KEY_HINT_CLASS}>
            {mod} ↵
          </kbd>
        </button>
      )}
    </form>
  );
}

/** Focuses `ref` again each time `request` changes after mount (autoFocus covers the mount). */
function useRefocus<T extends HTMLElement>(request: number) {
  const ref = useRef<T>(null);
  const first = useRef(request);
  useEffect(() => {
    if (request !== first.current) ref.current?.focus();
  }, [request]);
  return ref;
}

function CategoryPanel({ groups, focusRequest, ...form }: PanelProps) {
  const [categoryId, setCategoryId] = useState('');
  const selectRef = useRefocus<HTMLSelectElement>(focusRequest);
  const category = groups.flatMap((group) => group.categories).find((c) => c.id === categoryId);
  const edit: BulkEdit | null = category
    ? { changes: { categoryId: category.id }, label: `Set ${category.name}` }
    : null;
  return (
    <PanelForm {...form} edit={edit}>
      <label className={FIELD_LABEL_CLASS}>
        Category
        <select
          ref={selectRef}
          autoFocus
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          className={INPUT_CLASS}
        >
          <option value="">Choose a Category</option>
          <CategoryOptions groups={groups} />
        </select>
      </label>
    </PanelForm>
  );
}

function CategoryOptions({ groups }: { groups: CategoryGroup[] }) {
  return groups.map((group) => (
    <optgroup key={group.id} label={group.name}>
      {group.categories.map((option) => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </optgroup>
  ));
}

function PayeePanel({ payeeNames, ...form }: PanelProps) {
  const listId = useId();
  const [name, setName] = useState('');
  const payeeName = name.trim();
  const edit: BulkEdit | null = payeeName
    ? { changes: { payeeName }, label: `Set ${payeeName}` }
    : null;
  return (
    <PanelForm {...form} edit={edit}>
      <label className={FIELD_LABEL_CLASS}>
        Payee
        <input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          list={listId}
          maxLength={MAX_PAYEE_NAME_LENGTH}
          autoComplete="off"
          placeholder="Pick or type a new name"
          className={INPUT_CLASS}
        />
        <datalist id={listId}>
          {payeeNames.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      </label>
    </PanelForm>
  );
}

function AddTagPanel({ tags, ...form }: PanelProps) {
  const listId = useId();
  const [name, setName] = useState('');
  const tagName = name.trim();
  const edit: BulkEdit | null = tagName
    ? { changes: { addTagNames: [tagName] }, label: `Added ${tagName}` }
    : null;
  return (
    <PanelForm {...form} edit={edit}>
      <label className={FIELD_LABEL_CLASS}>
        Tag
        <input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          list={listId}
          autoComplete="off"
          placeholder="Pick or type a new Tag"
          className={INPUT_CLASS}
        />
        <datalist id={listId}>
          {tags.map((tag) => (
            <option key={tag.id} value={tag.name} />
          ))}
        </datalist>
      </label>
    </PanelForm>
  );
}

function RemoveTagPanel({ removableTags, ...form }: PanelProps) {
  const [tagId, setTagId] = useState(removableTags[0]?.id ?? '');
  if (removableTags.length === 0) {
    return <p className="text-sm text-muted">The selected Transactions have no Tags.</p>;
  }
  // The selection can change while the panel is open: then the first Tag is the one shown.
  const tag = removableTags.find((option) => option.id === tagId) ?? removableTags[0];
  const edit: BulkEdit | null = tag
    ? { changes: { removeTagIds: [tag.id] }, label: `Removed ${tag.name}` }
    : null;
  return (
    <PanelForm {...form} edit={edit}>
      <label className={FIELD_LABEL_CLASS}>
        Tag
        <select
          autoFocus
          value={tag?.id}
          onChange={(event) => setTagId(event.target.value)}
          className={INPUT_CLASS}
        >
          {removableTags.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </label>
    </PanelForm>
  );
}
