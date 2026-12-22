import { describe, expect, test } from 'vitest';
import { accountFormErrors, missingFieldErrors, withoutField } from './form-errors';

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

describe('accountFormErrors', () => {
  test('files the opening balance under the field it is typed in', () => {
    expect(accountFormErrors({ openingBalanceMinor: 'Not an amount', iban: 'Bad IBAN' })).toEqual({
      openingBalance: 'Not an amount',
      iban: 'Bad IBAN',
    });
  });

  test('shows a refused Holder beside its field', () => {
    expect(accountFormErrors({ holderId: 'Unknown Holder' })).toEqual({
      holderId: 'Unknown Holder',
    });
  });

  test('keeps only the fields the form shows', () => {
    expect(accountFormErrors({ archivedAt: 'Nope' })).toEqual({});
    expect(accountFormErrors(undefined)).toEqual({});
  });
});

describe('missingFieldErrors', () => {
  test('asks for the Bank and the name when they are blank', () => {
    expect(missingFieldErrors(form({ bankId: '', name: '  ' }))).toEqual({
      bankId: 'Choose the Bank this Account is at',
      name: 'Account name is required',
    });
  });

  test('is empty when both are given', () => {
    expect(missingFieldErrors(form({ bankId: 'b1', name: 'Savings' }))).toEqual({});
  });
});

describe('withoutField', () => {
  test("drops one field's error and keeps the rest", () => {
    expect(withoutField({ bankId: 'a', name: 'b' }, 'bankId')).toEqual({ name: 'b' });
  });
});
