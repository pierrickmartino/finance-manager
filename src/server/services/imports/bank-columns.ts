import type { PreviewEntry } from './pipeline';

/**
 * The columns of a Transaction its bank entry fills, whether the Import adds the Transaction or
 * links it (ADR-0049). The amount and Currency are not among them: a link leaves both as typed.
 */
const BANK_COLUMNS: readonly (readonly [
  column: string,
  valueOf: (entry: PreviewEntry) => string | null,
])[] = [
  ['booking_date', (entry) => entry.bookingDate],
  ['value_date', (entry) => entry.valueDate],
  ['fingerprint', (entry) => entry.fingerprint],
  ['bank_reference', (entry) => entry.bankReference],
  ['raw_description', (entry) => entry.rawDescription],
  ['counterparty_name', (entry) => entry.counterpartyName],
  ['counterparty_iban', (entry) => entry.counterpartyIban],
  ['payment_reference', (entry) => entry.paymentReference],
  [
    'bundled_details',
    (entry) => (entry.bundledDetails === null ? null : JSON.stringify(entry.bundledDetails)),
  ],
];

interface BankColumns {
  /** The columns, as an SQL list. */
  names: string;
  /** Their query parameters, as an SQL list in the same order. */
  parameters: string;
  values: (string | null)[];
}

/** The bank columns of an entry, as SQL whose parameters start at `firstParameter`. */
export function bankColumns(entry: PreviewEntry, firstParameter: number): BankColumns {
  return {
    names: BANK_COLUMNS.map(([column]) => column).join(', '),
    parameters: BANK_COLUMNS.map((_column, index) => `$${firstParameter + index}`).join(', '),
    values: BANK_COLUMNS.map(([, valueOf]) => valueOf(entry)),
  };
}
