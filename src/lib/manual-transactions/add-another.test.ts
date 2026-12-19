import { describe, expect, it } from 'vitest';
import { addAnotherValues, manualTransactionValues } from './add-another';

describe('addAnotherValues', () => {
  const added = {
    accountId: 'account-1',
    bookingDate: '2025-03-01',
    amount: '-45.90',
    description: 'Coop Pronto',
    counterpartyName: 'Coop',
  };

  it('keeps the date and the Account for the next Manual transaction', () => {
    const next = addAnotherValues(added);

    expect(next.bookingDate).toBe('2025-03-01');
    expect(next.accountId).toBe('account-1');
  });

  it('clears the description and the amount, and the counterparty with them', () => {
    const next = addAnotherValues(added);

    expect(next.description).toBe('');
    expect(next.amount).toBe('');
    expect(next.counterpartyName).toBe('');
  });

  it('leaves the values it was given as they were', () => {
    addAnotherValues(added);

    expect(added.description).toBe('Coop Pronto');
  });
});

describe('manualTransactionValues', () => {
  it('reads the submitted fields, a missing one as blank', () => {
    const formData = new FormData();
    formData.set('accountId', 'account-1');
    formData.set('bookingDate', '2025-03-01');
    formData.set('amount', '-12');
    formData.set('description', 'Migros');

    expect(manualTransactionValues(formData)).toEqual({
      accountId: 'account-1',
      bookingDate: '2025-03-01',
      amount: '-12',
      description: 'Migros',
      counterpartyName: '',
    });
  });
});
