'use client';

import { ActionForm } from '@/components/action-form';
import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { ChoiceField } from '@/components/choice-field';
import { FieldError, SubmitButton } from '@/components/form';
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

export function EditLifePolicyForm({ lifePolicy, holders }: EditLifePolicyFormProps) {
  return (
    <ActionForm
      action={updateLifePolicyAction.bind(null, lifePolicy.id)}
      label="Edit Life policy"
      successMessage="Life policy saved."
    >
      <LifePolicyFields holders={holders} lifePolicy={lifePolicy} />
      <SubmitButton isPending={false} tone="secondary">
        Save Life policy
      </SubmitButton>
    </ActionForm>
  );
}
