'use client';

import { ActionForm } from '@/components/action-form';
import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { ChoiceField } from '@/components/choice-field';
import { FieldError, SubmitButton, TextField } from '@/components/form';
import { MissingPrerequisite } from '@/components/missing-prerequisite';
import { DANGER_BUTTON_CLASS } from '@/components/surface';
import { addHref } from '@/lib/add-param';
import { PENSION_PATH } from '@/lib/pension/links';
import { PENSION_ASSET_TYPE_LABELS, PENSION_ASSET_TYPES } from '@/lib/pension/types';
import type { Holder, PensionAsset } from '@/server/services/pension';
import {
  createPensionAssetAction,
  deletePensionAssetAction,
  updatePensionAssetAction,
} from './actions';

const NAME_MAX_LENGTH = 100;

const TYPE_OPTIONS = PENSION_ASSET_TYPES.map((type) => ({
  value: type,
  label: PENSION_ASSET_TYPE_LABELS[type],
}));

interface PensionAssetFieldsProps {
  holders: readonly Holder[];
  /** Prefills the fields for editing. */
  pensionAsset?: PensionAsset;
}

function PensionAssetFields({ holders, pensionAsset }: PensionAssetFieldsProps) {
  return (
    <>
      <TextField
        label="Pension asset name"
        name="name"
        required
        maxLength={NAME_MAX_LENGTH}
        autoComplete="off"
        defaultValue={pensionAsset?.name}
      />
      <ChoiceField
        label="Holder"
        name="holderId"
        required
        defaultValue={pensionAsset?.holderId}
        placeholder="Choose whose it is"
        options={holders.map(({ id, name }) => ({ value: id, label: name }))}
      />
      <ChoiceField
        label="Type"
        name="type"
        defaultValue={pensionAsset?.type ?? PENSION_ASSET_TYPES[0]}
        options={TYPE_OPTIONS}
      />
    </>
  );
}

/**
 * The Add drawer's Pension asset form: its name, Holder and type. The Holder is required, so with
 * none yet the drawer links to adding one instead. Once created, the drawer closes and the page
 * announces it.
 */
export function CreatePensionAssetForm({ holders }: { holders: readonly Holder[] }) {
  if (holders.length === 0) {
    return (
      <MissingPrerequisite href={addHref(PENSION_PATH, '', 'holder')} action="Add Holder">
        A Pension asset belongs to a Holder, and there is none yet.
      </MissingPrerequisite>
    );
  }
  return <CreatePensionAssetFields holders={holders} />;
}

function CreatePensionAssetFields({ holders }: { holders: readonly Holder[] }) {
  const [state, formAction, isPending] = useCreateAction(
    createPensionAssetAction,
    (pensionAsset) => ({ announce: `Pension asset ${pensionAsset.name} added.` }),
  );
  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <PensionAssetFields holders={holders} />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

interface EditPensionAssetFormProps {
  pensionAsset: PensionAsset;
  holders: readonly Holder[];
}

export function EditPensionAssetForm({ pensionAsset, holders }: EditPensionAssetFormProps) {
  return (
    <ActionForm
      action={updatePensionAssetAction.bind(null, pensionAsset.id)}
      label="Edit Pension asset"
      successMessage="Pension asset saved."
    >
      <PensionAssetFields holders={holders} pensionAsset={pensionAsset} />
      <SubmitButton isPending={false} tone="secondary">
        Save Pension asset
      </SubmitButton>
    </ActionForm>
  );
}

/** Deletes the Pension asset with its values, once confirmed. */
export function DeletePensionAssetButton({ pensionAsset }: { pensionAsset: PensionAsset }) {
  return (
    <ActionForm
      action={deletePensionAssetAction.bind(null, pensionAsset.id)}
      label={`Delete ${pensionAsset.name}`}
      confirmMessage={`Delete ${pensionAsset.name} and its values? To keep its history, record a value of zero instead.`}
    >
      <button type="submit" className={`touch-target ${DANGER_BUTTON_CLASS}`}>
        Delete Pension asset
      </button>
    </ActionForm>
  );
}
