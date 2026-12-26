'use client';

import { ActionForm } from '@/components/action-form';
import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { EditDrawerForm, useSaveAction } from '@/components/edit-drawer';
import { FieldError, TextField } from '@/components/form';
import { DANGER_BUTTON_CLASS } from '@/components/surface';
import type { Holder } from '@/server/services/pension';
import { createHolderAction, deleteHolderAction, renameHolderAction } from './actions';

const NAME_MAX_LENGTH = 100;

/** A Holder's fields, the same to add one and to edit it. */
function HolderFields({ holder }: { holder?: Holder }) {
  return (
    <TextField
      label="Holder name"
      name="name"
      required
      maxLength={NAME_MAX_LENGTH}
      autoComplete="off"
      defaultValue={holder?.name}
    />
  );
}

/** The Add drawer's Holder form: its name. Once created, the drawer closes and the page says so. */
export function CreateHolderForm() {
  const [state, formAction, isPending] = useCreateAction(createHolderAction, (holder) => ({
    announce: `Holder ${holder.name} added.`,
  }));
  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <HolderFields />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

/** The Edit drawer's Holder form: its name. */
export function EditHolderForm({ holder }: { holder: Holder }) {
  const [state, formAction, isPending] = useSaveAction(
    renameHolderAction.bind(null, holder.id),
    (saved) => ({ announce: `Holder ${saved.name} saved.` }),
  );
  return (
    <EditDrawerForm action={formAction} isPending={isPending}>
      <HolderFields holder={holder} />
      {state && !state.ok && <FieldError message={state.error} />}
    </EditDrawerForm>
  );
}

/** Deletes the Holder, once confirmed; refused, saying why, while a 3a Account, a Pension asset
 * or a Life policy names it. */
export function DeleteHolderButton({ holder }: { holder: Holder }) {
  return (
    <ActionForm
      action={deleteHolderAction.bind(null, holder.id)}
      label={`Delete ${holder.name}`}
      confirmMessage={`Delete the Holder ${holder.name}?`}
    >
      <button type="submit" className={`touch-target ${DANGER_BUTTON_CLASS}`}>
        Delete Holder
      </button>
    </ActionForm>
  );
}
