'use client';

import { ActionForm } from '@/components/action-form';
import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { EditDrawerForm, useSaveAction } from '@/components/edit-drawer';
import { FieldError, TextField } from '@/components/form';
import { DANGER_BUTTON_CLASS } from '@/components/surface';
import type { TaxGroup } from '@/server/services/tax';
import { createTaxGroupAction, deleteTaxGroupAction, renameTaxGroupAction } from '../actions';

const NAME_MAX_LENGTH = 100;

/** The Add drawer's Tax group form: its name. */
export function CreateTaxGroupForm() {
  const [state, formAction, isPending] = useCreateAction(createTaxGroupAction, (taxGroup) => ({
    announce: `Tax group ${taxGroup.name} added.`,
  }));
  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <TextField
        label="Tax group name"
        name="name"
        required
        maxLength={NAME_MAX_LENGTH}
        autoComplete="off"
      />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

interface TaxGroupProps {
  taxGroup: TaxGroup;
}

/** The Edit drawer's Tax group form: its name. */
export function EditTaxGroupForm({ taxGroup }: TaxGroupProps) {
  const [state, formAction, isPending] = useSaveAction(
    renameTaxGroupAction.bind(null, taxGroup.id),
    (saved) => ({ announce: `Tax group ${saved.name} saved.` }),
  );
  return (
    <EditDrawerForm action={formAction} isPending={isPending}>
      <TextField
        label="Tax group name"
        name="name"
        required
        maxLength={NAME_MAX_LENGTH}
        autoComplete="off"
        defaultValue={taxGroup.name}
      />
      {state && !state.ok && <FieldError message={state.error} />}
    </EditDrawerForm>
  );
}

/** Deletes the Tax group, once confirmed: its Categories only lose their mark. */
export function DeleteTaxGroupButton({ taxGroup, year }: TaxGroupProps & { year: number }) {
  return (
    <ActionForm
      action={deleteTaxGroupAction.bind(null, taxGroup.id, year)}
      label={`Delete ${taxGroup.name}`}
      confirmMessage={`Delete the Tax group ${taxGroup.name}? Its Categories stay, with no Tax group.`}
    >
      <button type="submit" className={`touch-target ${DANGER_BUTTON_CLASS}`}>
        Delete Tax group
      </button>
    </ActionForm>
  );
}
