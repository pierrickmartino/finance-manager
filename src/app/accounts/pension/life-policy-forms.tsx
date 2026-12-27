'use client';

import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { ChoiceField } from '@/components/choice-field';
import { EditDrawerForm, useSaveAction } from '@/components/edit-drawer';
import { FieldError } from '@/components/form';
import type { Holder, LifePolicy } from '@/server/services/pension';
import { createLifePolicyAction, updateLifePolicyAction } from './actions';
import { HeldAssetFields } from './held-asset-forms';
import { HolderNeeded } from './holder-field';
import { TIED_TO_3A_CHOICE } from './view';

const TIED_TO_3A_OPTIONS = [
  { value: TIED_TO_3A_CHOICE.yes, label: 'Yes' },
  { value: TIED_TO_3A_CHOICE.no, label: 'No, it can be surrendered freely' },
];

interface LifePolicyFieldsProps {
  holders: readonly Holder[];
  /** Prefills the fields for editing. */
  lifePolicy?: LifePolicy;
}

function tiedTo3aDefault(lifePolicy: LifePolicy | undefined): string | undefined {
  if (!lifePolicy) return undefined;
  return lifePolicy.isTiedTo3a ? TIED_TO_3A_CHOICE.yes : TIED_TO_3A_CHOICE.no;
}

function LifePolicyFields({ holders, lifePolicy }: LifePolicyFieldsProps) {
  return (
    <>
      <HeldAssetFields item="Life policy" holders={holders} asset={lifePolicy} />
      <ChoiceField
        label="Tied to 3a"
        name="isTiedTo3a"
        required
        defaultValue={tiedTo3aDefault(lifePolicy)}
        placeholder="Choose yes or no"
        options={TIED_TO_3A_OPTIONS}
      />
    </>
  );
}

/**
 * The Add drawer's Life policy form: its name, Holder and whether it is tied to 3a, which is never
 * assumed. With no Holder yet the drawer links to adding one instead. Once created, the drawer
 * closes and the page announces it.
 */
export function CreateLifePolicyForm({ holders }: { holders: readonly Holder[] }) {
  if (holders.length === 0) return <HolderNeeded item="Life policy" />;
  return <CreateLifePolicyFields holders={holders} />;
}

function CreateLifePolicyFields({ holders }: { holders: readonly Holder[] }) {
  const [state, formAction, isPending] = useCreateAction(createLifePolicyAction, (lifePolicy) => ({
    announce: `Life policy ${lifePolicy.name} added.`,
  }));
  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <LifePolicyFields holders={holders} />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

interface EditLifePolicyFormProps {
  lifePolicy: LifePolicy;
  holders: readonly Holder[];
}

/** The Edit drawer's Life policy form, with the fields it was added with. */
export function EditLifePolicyForm({ lifePolicy, holders }: EditLifePolicyFormProps) {
  const [state, formAction, isPending] = useSaveAction(
    updateLifePolicyAction.bind(null, lifePolicy.id),
    (saved) => ({ announce: `Life policy ${saved.name} saved.` }),
  );
  return (
    <EditDrawerForm action={formAction} isPending={isPending}>
      <LifePolicyFields holders={holders} lifePolicy={lifePolicy} />
      {state && !state.ok && <FieldError message={state.error} />}
    </EditDrawerForm>
  );
}
