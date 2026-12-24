'use client';

import { ActionForm } from '@/components/action-form';
import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { Icon } from '@/components/app-shell/icon';
import { FieldError, SubmitButton, TextField } from '@/components/form';
import { DANGER_BUTTON_CLASS } from '@/components/surface';
import type { RealEstate } from '@/server/services/real-estate';
import { createRealEstateAction, deleteRealEstateAction, renameRealEstateAction } from './actions';

const NAME_MAX_LENGTH = 100;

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
      <TextField
        label="Real Estate name"
        name="name"
        required
        maxLength={NAME_MAX_LENGTH}
        autoComplete="off"
      />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

export function RenameRealEstateForm({ realEstate }: { realEstate: RealEstate }) {
  return (
    <ActionForm
      action={renameRealEstateAction.bind(null, realEstate.id)}
      label="Rename Real Estate"
      successMessage="Renamed."
    >
      <TextField
        label="Name"
        name="name"
        required
        maxLength={NAME_MAX_LENGTH}
        defaultValue={realEstate.name}
      />
      <SubmitButton isPending={false}>Rename</SubmitButton>
    </ActionForm>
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
      <button type="submit" className={`inline-flex items-center gap-1.5 ${DANGER_BUTTON_CLASS}`}>
        <Icon name="trash" />
        Delete Real Estate
      </button>
    </ActionForm>
  );
}
