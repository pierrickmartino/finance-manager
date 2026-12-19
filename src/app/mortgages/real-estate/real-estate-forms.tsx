'use client';

import { useActionState } from 'react';
import { ActionForm } from '@/components/action-form';
import { AddDrawerForm, useAddDrawer } from '@/components/add-drawer';
import { DateInputField } from '@/components/date-field';
import { FieldError, SubmitButton, TextField } from '@/components/form';
import type { ActionResult } from '@/server/actions';
import { useFormatter } from '@/components/formatter-provider';
import { DANGER_BUTTON_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import type { RealEstate, Valuation } from '@/server/services/real-estate';
import {
  createRealEstateAction,
  deleteRealEstateAction,
  deleteValuationAction,
  recordValuationAction,
  renameRealEstateAction,
  updateValuationAction,
} from './actions';

const NAME_MAX_LENGTH = 100;

/**
 * The Add drawer's Real Estate form: its name. Once created, the drawer closes and the page
 * announces it, the new Real Estate on its ledger.
 */
export function CreateRealEstateForm() {
  const { finish } = useAddDrawer();
  const [state, formAction, isPending] = useActionState(
    async (previous: ActionResult<RealEstate> | null, formData: FormData) => {
      const result = await createRealEstateAction(previous, formData);
      if (result.ok) finish({ announce: `Real Estate ${result.data.name} added.` });
      return result;
    },
    null,
  );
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
      <button type="submit" className={DANGER_BUTTON_CLASS}>
        Delete Real Estate
      </button>
    </ActionForm>
  );
}

/**
 * The Add drawer's Valuation form, the Real Estate fixed: what it is worth on a date, in CHF only
 * (ADR-0045). Once recorded, the drawer closes and the page announces it.
 */
export function RecordValuationForm({
  realEstate,
}: {
  realEstate: Pick<RealEstate, 'id' | 'name'>;
}) {
  const fmt = useFormatter();
  const { finish } = useAddDrawer();
  const [state, formAction, isPending] = useActionState(
    async (previous: ActionResult<Valuation> | null, formData: FormData) => {
      const result = await recordValuationAction(realEstate.id, previous, formData);
      if (result.ok) finish({ announce: `Valuation of ${fmt.date(result.data.date)} added.` });
      return result;
    },
    null,
  );
  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <TextField label="Real Estate" value={realEstate.name} readOnly />
      <DateInputField label="Date" name="date" required />
      <TextField
        label={`Valuation (${BASE_CURRENCY})`}
        name="amount"
        required
        inputMode="decimal"
        placeholder={fmt.amount(150_000_000, { isWhole: true })}
        hint="Zero records a sale."
      />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

/** Edits a Valuation's date or amount, its current ones filled in. */
export function EditValuationForm({ valuation }: { valuation: Valuation }) {
  const fmt = useFormatter();
  return (
    <ActionForm
      action={updateValuationAction.bind(null, valuation.id)}
      label={`Edit the Valuation of ${fmt.date(valuation.date)}`}
      successMessage="Valuation saved."
    >
      <DateInputField label="Date" name="date" required defaultValue={valuation.date} />
      <TextField
        label={`Valuation (${BASE_CURRENCY})`}
        name="amount"
        required
        inputMode="decimal"
        defaultValue={fmt.amount(valuation.amountMinor, {
          currency: BASE_CURRENCY,
          hasCurrencyCode: false,
        })}
      />
      <SubmitButton isPending={false}>Save Valuation</SubmitButton>
    </ActionForm>
  );
}

/** Deletes one Valuation, once confirmed. */
export function DeleteValuationButton({ valuation }: { valuation: Valuation }) {
  const fmt = useFormatter();
  const date = fmt.date(valuation.date);
  return (
    <ActionForm
      action={deleteValuationAction.bind(null, valuation.id)}
      label={`Delete the Valuation of ${date}`}
      confirmMessage={`Delete the Valuation of ${date}?`}
    >
      <button type="submit" className={DANGER_BUTTON_CLASS}>
        Delete
      </button>
    </ActionForm>
  );
}
