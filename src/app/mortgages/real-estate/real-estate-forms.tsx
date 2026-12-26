'use client';

import { ActionForm } from '@/components/action-form';
import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { EditDrawerForm, useSaveAction } from '@/components/edit-drawer';
import { FieldError, TextField } from '@/components/form';
import { DANGER_BUTTON_CLASS } from '@/components/surface';
import type { RealEstate } from '@/server/services/real-estate';
import { createRealEstateAction, deleteRealEstateAction, renameRealEstateAction } from './actions';

const NAME_MAX_LENGTH = 100;

/** A Real Estate's fields, the same to add one and to edit it. */
function RealEstateFields({ realEstate }: { realEstate?: RealEstate }) {
  return (
    <TextField
      label="Real Estate name"
      name="name"
      required
      maxLength={NAME_MAX_LENGTH}
      autoComplete="off"
      defaultValue={realEstate?.name}
    />
  );
}

/**
 * The Add drawer's Real Estate form: its name. Once created, the drawer closes and the page
 * announces it, the new Real Estate on its ledger.
 */
export function CreateRealEstateForm() {
  const [state, formAction, isPending] = useCreateAction(createRealEstateAction, (realEstate) => ({
    announce: `Real Estate ${realEstate.name} added.`,
  }));
  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <RealEstateFields />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

/** The Edit drawer's Real Estate form: its name. */
export function EditRealEstateForm({ realEstate }: { realEstate: RealEstate }) {
  const [state, formAction, isPending] = useSaveAction(
    renameRealEstateAction.bind(null, realEstate.id),
    (saved) => ({ announce: `Real Estate ${saved.name} saved.` }),
  );
  return (
    <EditDrawerForm action={formAction} isPending={isPending}>
      <RealEstateFields realEstate={realEstate} />
      {state && !state.ok && <FieldError message={state.error} />}
    </EditDrawerForm>
  );
}

/** Deletes the Real Estate with its Valuations, once confirmed. */
export function DeleteRealEstateButton({ realEstate }: { realEstate: RealEstate }) {
  return (
    <ActionForm
      action={deleteRealEstateAction.bind(null, realEstate.id)}
      label={`Delete ${realEstate.name}`}
      confirmMessage={`Delete ${realEstate.name} and its Valuations?`}
    >
      <button type="submit" className={`touch-target ${DANGER_BUTTON_CLASS}`}>
        Delete Real Estate
      </button>
    </ActionForm>
  );
}
