'use client';

import { ActionForm } from '@/components/action-form';
import { SubmitButton, TextField } from '@/components/form';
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

export function CreateRealEstateForm() {
  return (
    <ActionForm action={createRealEstateAction} label="New Real Estate" successMessage="Added.">
      <TextField label="Real Estate name" name="name" required maxLength={NAME_MAX_LENGTH} />
      <SubmitButton isPending={false}>Add Real Estate</SubmitButton>
    </ActionForm>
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

/** Records a Valuation: what the Real Estate is worth on a date, in CHF only (ADR-0045). */
export function RecordValuationForm({ realEstateId }: { realEstateId: string }) {
  const fmt = useFormatter();
  return (
    <ActionForm
      action={recordValuationAction.bind(null, realEstateId)}
      label="Add a Valuation"
      successMessage="Valuation added."
    >
      <TextField label="Date" name="date" type="date" required />
      <TextField
        label={`Valuation (${BASE_CURRENCY})`}
        name="amount"
        required
        inputMode="decimal"
        placeholder={fmt.amount(150_000_000, { isWhole: true })}
        hint="Zero records a sale."
      />
      <SubmitButton isPending={false}>Add Valuation</SubmitButton>
    </ActionForm>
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
      <TextField label="Date" name="date" type="date" required defaultValue={valuation.date} />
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
