'use client';

import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { ChoiceField } from '@/components/choice-field';
import { EditDrawerForm, useSaveAction } from '@/components/edit-drawer';
import { FieldError } from '@/components/form';
import { PENSION_ASSET_TYPE_LABELS, PENSION_ASSET_TYPES } from '@/lib/pension/types';
import type { Holder, PensionAsset } from '@/server/services/pension';
import { createPensionAssetAction, updatePensionAssetAction } from './actions';
import { HeldAssetFields } from './held-asset-forms';
import { HolderNeeded } from './holder-field';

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
      <HeldAssetFields item="Pension asset" holders={holders} asset={pensionAsset} />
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
  if (holders.length === 0) return <HolderNeeded item="Pension asset" />;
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

/** The Edit drawer's Pension asset form, with the fields it was added with. */
export function EditPensionAssetForm({ pensionAsset, holders }: EditPensionAssetFormProps) {
  const [state, formAction, isPending] = useSaveAction(
    updatePensionAssetAction.bind(null, pensionAsset.id),
    (saved) => ({ announce: `Pension asset ${saved.name} saved.` }),
  );
  return (
    <EditDrawerForm action={formAction} isPending={isPending}>
      <PensionAssetFields holders={holders} pensionAsset={pensionAsset} />
      {state && !state.ok && <FieldError message={state.error} />}
    </EditDrawerForm>
  );
}
