import type { Ref } from 'react';
import { DateInputField } from '@/components/date-field';
import { TextField } from '@/components/form';
import { useFormatter } from '@/components/formatter-provider';
import type { ManualTransactionValues } from '@/lib/manual-transactions/add-another';
import { typedDirection, type MoneyDirection } from '@/lib/manual-transactions/direction';
import { MoneyDirectionField } from './money-direction-field';

interface ManualTransactionFieldsProps {
  /** What the fields start with, the amount without a sign. */
  values: Omit<ManualTransactionValues, 'accountId'>;
  direction: MoneyDirection;
  onDirectionChange: (direction: MoneyDirection) => void;
  /** The Account's Currency; undefined until an Account is chosen. */
  currency: string | undefined;
  amountError: string | undefined;
  amountRef?: Ref<HTMLInputElement>;
}

/**
 * A Manual transaction's fields, the same to add one and to edit it: its date, whether its money
 * goes out or comes in, its amount without a sign, its description and its counterparty.
 */
export function ManualTransactionFields({
  values,
  direction,
  onDirectionChange,
  currency,
  amountError,
  amountRef,
}: ManualTransactionFieldsProps) {
  const fmt = useFormatter();
  return (
    <>
      <DateInputField label="Date" name="bookingDate" required defaultValue={values.bookingDate} />
      <MoneyDirectionField value={direction} onChange={onDirectionChange} />
      <TextField
        label={currency ? `Amount (${currency})` : 'Amount'}
        name="amount"
        inputMode="decimal"
        required
        autoComplete="off"
        ref={amountRef}
        // Opened to type an amount: the date already holds one.
        data-autofocus
        placeholder={fmt.amount(123450)}
        defaultValue={values.amount}
        // A sign typed by habit keeps its meaning, and the choice shows it.
        onChange={(event) => onDirectionChange(typedDirection(event.target.value) ?? direction)}
        error={amountError}
      />
      <TextField
        label="Description"
        name="description"
        required
        maxLength={500}
        autoComplete="off"
        defaultValue={values.description}
      />
      <TextField
        label="Counterparty"
        name="counterpartyName"
        maxLength={500}
        autoComplete="off"
        defaultValue={values.counterpartyName}
      />
    </>
  );
}
