/** The Account form's errors, by the form's field names: pure, so they test without a browser. */

import type { FieldErrors } from '@/server/services/errors';

/** The form's fields, in the order they show: the first in error gets the focus. */
export const ACCOUNT_FORM_FIELDS = [
  'bankId',
  'name',
  'kind',
  'currency',
  'openingBalance',
  'openingDate',
  'holderId',
  'iban',
  'importFormat',
] as const;

/** Where a field the service names is typed in the form, when its name differs. */
const FORM_FIELD_OF: Readonly<Record<string, string>> = { openingBalanceMinor: 'openingBalance' };

const MISSING: Readonly<Record<string, string>> = {
  bankId: 'Choose the Bank this Account is at',
  name: 'Account name is required',
};

/** The service's field errors under the form's field names, keeping only fields the form shows. */
export function accountFormErrors(fieldErrors: FieldErrors | undefined): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const [field, message] of Object.entries(fieldErrors ?? {})) {
    const formField = FORM_FIELD_OF[field] ?? field;
    if ((ACCOUNT_FORM_FIELDS as readonly string[]).includes(formField)) errors[formField] = message;
  }
  return errors;
}

/** The required fields left blank, each with what to do. */
export function missingFieldErrors(formData: FormData): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const [field, message] of Object.entries(MISSING)) {
    const value = formData.get(field);
    if (typeof value !== 'string' || value.trim() === '') errors[field] = message;
  }
  return errors;
}

/** The errors without one field's. */
export function withoutField(
  errors: Record<string, string>,
  field: string,
): Record<string, string> {
  return Object.fromEntries(Object.entries(errors).filter(([name]) => name !== field));
}
