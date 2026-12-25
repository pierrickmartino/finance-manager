'use client';

import { ActionForm } from '@/components/action-form';
import { SubmitButton, TextField } from '@/components/form';
import { setTaxFxRatesAction } from '../actions';

interface TaxFxRatesFormProps {
  year: number;
  currency: string;
  /** As written in the user's number format; empty when not entered. */
  average: string;
  /** Null while the year is running: its balances take today's FX rate. */
  yearEnd: string | null;
}

/** One Currency's Tax FX rates, saved together; emptying a field removes its rate. */
export function TaxFxRatesForm({ year, currency, average, yearEnd }: TaxFxRatesFormProps) {
  const field = { inputMode: 'decimal', autoComplete: 'off', size: 12 } as const;
  return (
    <ActionForm
      action={setTaxFxRatesAction.bind(null, year, currency)}
      label={`Tax FX rates, ${currency}`}
      successMessage={`Rates of ${currency} saved.`}
    >
      <TextField label="Average rate" name="average" defaultValue={average} {...field} />
      {yearEnd !== null && (
        <TextField label="31 December rate" name="yearEnd" defaultValue={yearEnd} {...field} />
      )}
      <SubmitButton isPending={false} tone="secondary">
        Save
      </SubmitButton>
    </ActionForm>
  );
}
