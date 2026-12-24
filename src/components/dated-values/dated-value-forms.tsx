'use client';

import { ActionForm } from '@/components/action-form';
import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { Icon } from '@/components/app-shell/icon';
import { DateInputField } from '@/components/date-field';
import { FieldError, SubmitButton, TextField } from '@/components/form';
import { useFormatter } from '@/components/formatter-provider';
import { ICON_BUTTON_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import { capitalized } from '@/lib/text';
import type { ActionResult } from '@/server/actions';

/** What an item is worth on a date, in CHF minor units: a Valuation, or a value of its kind. */
export interface DatedAmount {
  id: string;
  date: string;
  amountMinor: number;
}

type ValueAction = (previous: unknown, formData: FormData) => Promise<ActionResult<DatedAmount>>;

interface RecordDatedValueFormProps {
  /** The value inside a sentence: "Valuation", "value". */
  noun: string;
  /** The item it is of, fixed and shown read-only: its glossary name, then its own. */
  asset: { label: string; name: string };
  action: ValueAction;
  /** Under the date: which one to enter. */
  dateHint?: string;
  /** Under the amount: what to enter, and what zero says. */
  hint: string;
}

/**
 * The Add drawer's form for what an item is worth on a date, in CHF only, the item fixed. Once
 * recorded, the drawer closes and the page announces it.
 */
export function RecordDatedValueForm({
  noun,
  asset,
  action,
  dateHint,
  hint,
}: RecordDatedValueFormProps) {
  const fmt = useFormatter();
  const label = capitalized(noun);
  const [state, formAction, isPending] = useCreateAction(action, (value) => ({
    announce: `${label} of ${fmt.date(value.date)} added.`,
  }));
  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <TextField label={asset.label} value={asset.name} readOnly />
      <DateInputField label="Date" name="date" required hint={dateHint} />
      <TextField
        label={`${label} (${BASE_CURRENCY})`}
        name="amount"
        required
        inputMode="decimal"
        placeholder={fmt.amount(150_000_000, { isWhole: true })}
        hint={hint}
      />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

interface EditDatedValueFormProps {
  noun: string;
  value: DatedAmount;
  action: ValueAction;
}

/** Edits a value's date or amount, its current ones filled in. */
export function EditDatedValueForm({ noun, value, action }: EditDatedValueFormProps) {
  const fmt = useFormatter();
  const label = capitalized(noun);
  return (
    <ActionForm
      action={action}
      label={`Edit the ${noun} of ${fmt.date(value.date)}`}
      successMessage={`${label} saved.`}
    >
      <DateInputField label="Date" name="date" required defaultValue={value.date} />
      <TextField
        label={`${label} (${BASE_CURRENCY})`}
        name="amount"
        required
        inputMode="decimal"
        defaultValue={fmt.amount(value.amountMinor, {
          currency: BASE_CURRENCY,
          hasCurrencyCode: false,
        })}
      />
      <SubmitButton isPending={false} tone="secondary">
        Save {noun}
      </SubmitButton>
    </ActionForm>
  );
}

interface DeleteDatedValueButtonProps {
  noun: string;
  value: DatedAmount;
  action: () => Promise<ActionResult>;
}

/** Deletes one value, once confirmed. */
export function DeleteDatedValueButton({ noun, value, action }: DeleteDatedValueButtonProps) {
  const date = useFormatter().date(value.date);
  return (
    <ActionForm
      action={action}
      label={`Delete the ${noun} of ${date}`}
      confirmMessage={`Delete the ${noun} of ${date}?`}
    >
      <button
        type="submit"
        aria-label={`Delete the ${noun} of ${date}`}
        title="Delete"
        className={ICON_BUTTON_CLASS.danger}
      >
        <Icon name="trash" />
      </button>
    </ActionForm>
  );
}
