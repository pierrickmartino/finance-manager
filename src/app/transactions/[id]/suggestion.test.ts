import { describe, expect, test } from 'vitest';
import { offeredSuggestion } from './suggestion';

const groceries = { id: 'cat-1', name: 'Groceries' };
const blank = { hasPayee: false, hasCategory: false, isSplit: false };

describe('offeredSuggestion', () => {
  test('offers what look-alike Transactions were given', () => {
    expect(
      offeredSuggestion({
        ...blank,
        suggestion: { payeeName: 'Coop', category: groceries },
        readableName: 'Coop Exemple Carouge',
        payeeNames: ['Coop'],
      }),
    ).toEqual({ payeeName: 'Coop', category: groceries, source: 'history' });
  });

  test("without look-alikes, offers the bank's readable name as the Payee", () => {
    expect(
      offeredSuggestion({
        ...blank,
        suggestion: { payeeName: null, category: null },
        readableName: 'Pharmacie de la Fontaine Annemasse',
        payeeNames: [],
      }),
    ).toEqual({ payeeName: 'Pharmacie de la Fontaine Annemasse', category: null, source: 'bank' });
  });

  test('names an existing Payee as it is written, whatever the case of the bank name', () => {
    const offer = offeredSuggestion({
      ...blank,
      suggestion: { payeeName: null, category: null },
      readableName: 'Migros Exemple',
      payeeNames: ['MIGROS exemple'],
    });

    expect(offer?.payeeName).toBe('MIGROS exemple');
  });

  test('offers only what is still missing, and no Category for a split Transaction', () => {
    const suggestion = { payeeName: 'Coop', category: groceries };
    const named = offeredSuggestion({
      ...blank,
      hasPayee: true,
      suggestion,
      readableName: 'x',
      payeeNames: [],
    });
    const split = offeredSuggestion({
      ...blank,
      isSplit: true,
      hasPayee: true,
      suggestion,
      readableName: 'x',
      payeeNames: [],
    });

    expect(named).toEqual({ payeeName: null, category: groceries, source: 'history' });
    expect(split).toBeNull();
  });

  test('offers nothing for a name the bank left blank', () => {
    expect(
      offeredSuggestion({
        ...blank,
        suggestion: null,
        readableName: '(no description)',
        payeeNames: [],
      }),
    ).toBeNull();
  });
});
