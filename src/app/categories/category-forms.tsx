'use client';

import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { ChoiceField } from '@/components/choice-field';
import { EditDrawerForm, useSaveAction } from '@/components/edit-drawer';
import { FieldError, TextField } from '@/components/form';
import {
  createCategoryAction,
  createGroupAction,
  renameCategoryAction,
  updateGroupAction,
} from './actions';

/** A choice in one of the drawer's lists: its value and what the list says. */
export interface FieldOption {
  value: string;
  label: string;
}

interface CreateCategoryFormProps {
  /** Every group, by type as the page lists them. */
  groups: readonly FieldOption[];
  /** The group the page shows, which the form starts with. */
  defaultGroupId: string | undefined;
}

/**
 * The Add drawer's Category form: its group, starting from the one the page shows, and its name.
 * Once created, the drawer closes on its group, opened, and the page announces it.
 */
export function CreateCategoryForm({ groups, defaultGroupId }: CreateCategoryFormProps) {
  const [state, formAction, isPending] = useCreateAction(createCategoryAction, (category) => ({
    announce: `Category ${category.name} added.`,
    params: { group: category.groupId, category: null },
  }));

  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <ChoiceField
        label="Category group"
        name="groupId"
        options={groups}
        defaultValue={defaultGroupId}
        placeholder="Choose a Category group"
        required
      />
      <TextField label="Category name" name="name" required maxLength={100} autoComplete="off" />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

interface CreateCategoryGroupFormProps {
  /** The group types, Expense among them. */
  types: readonly FieldOption[];
}

/**
 * The Add drawer's Category group form: its name and type (Expense to start with). Once created,
 * the drawer closes on the new group, opened for its first Categories, and the page announces it.
 */
export function CreateCategoryGroupForm({ types }: CreateCategoryGroupFormProps) {
  const [state, formAction, isPending] = useCreateAction(createGroupAction, (group) => ({
    announce: `Category group ${group.name} added.`,
    params: { group: group.id, category: null },
  }));

  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <TextField label="Group name" name="name" required maxLength={100} autoComplete="off" />
      <ChoiceField label="Type" name="type" options={types} defaultValue="expense" />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

/** The Edit drawer's Category form: its name. Its group is changed from its menu, which warns first. */
export function EditCategoryForm({ id, name }: { id: string; name: string }) {
  const [state, formAction, isPending] = useSaveAction(
    renameCategoryAction.bind(null, id),
    (category) => ({ announce: `Category ${category.name} saved.` }),
  );

  return (
    <EditDrawerForm action={formAction} isPending={isPending}>
      <TextField
        label="Category name"
        name="name"
        required
        maxLength={100}
        autoComplete="off"
        defaultValue={name}
      />
      {state && !state.ok && <FieldError message={state.error} />}
    </EditDrawerForm>
  );
}

interface EditCategoryGroupFormProps extends CreateCategoryGroupFormProps {
  group: { id: string; name: string; type: string };
}

/** The Edit drawer's Category group form: its name and type. */
export function EditCategoryGroupForm({ group, types }: EditCategoryGroupFormProps) {
  const [state, formAction, isPending] = useSaveAction(
    updateGroupAction.bind(null, group.id),
    (saved) => ({ announce: `Category group ${saved.name} saved.` }),
  );

  return (
    <EditDrawerForm action={formAction} isPending={isPending}>
      <TextField
        label="Group name"
        name="name"
        required
        maxLength={100}
        autoComplete="off"
        defaultValue={group.name}
      />
      <ChoiceField label="Type" name="type" options={types} defaultValue={group.type} />
      {state && !state.ok && <FieldError message={state.error} />}
    </EditDrawerForm>
  );
}
