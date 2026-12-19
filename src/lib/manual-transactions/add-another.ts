/**
 * "Add and add another" in the Add drawer's Manual transaction form: the drawer stays open for
 * the next one of a batch. Pure, so what carries over is tested apart from the form.
 */

/** The Manual transaction form's values, as its fields hold them. */
export interface ManualTransactionValues {
  accountId: string;
  bookingDate: string;
  amount: string;
  description: string;
  counterpartyName: string;
}

/** The form's empty values: no Account chosen, no date yet. */
export const EMPTY_MANUAL_TRANSACTION: ManualTransactionValues = {
  accountId: '',
  bookingDate: '',
  amount: '',
  description: '',
  counterpartyName: '',
};

/**
 * The values the form starts the next Manual transaction with once one was added: the same date
 * and Account (a batch is usually one statement's), everything about the added row cleared.
 */
export function addAnotherValues(
  added: Readonly<ManualTransactionValues>,
): ManualTransactionValues {
  return {
    ...EMPTY_MANUAL_TRANSACTION,
    accountId: added.accountId,
    bookingDate: added.bookingDate,
  };
}

/** The form's values as submitted. */
export function manualTransactionValues(formData: FormData): ManualTransactionValues {
  const text = (name: keyof ManualTransactionValues) => {
    const value = formData.get(name);
    return typeof value === 'string' ? value : '';
  };
  return {
    accountId: text('accountId'),
    bookingDate: text('bookingDate'),
    amount: text('amount'),
    description: text('description'),
    counterpartyName: text('counterpartyName'),
  };
}
