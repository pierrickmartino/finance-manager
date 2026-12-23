import { describe, expect, test } from 'vitest';
import type { Payee } from '@/server/services/payees';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import { filterPayees, payeeCountText, payeeHref, payeeTotalText } from './view';

describe('payeeTotalText', () => {
  const fmt = createFormatter(DEFAULT_DISPLAY_SETTINGS);

  test('shows a Payee total in CHF', () => {
    expect(payeeTotalText(-123450, fmt)).toBe("CHF -1'234.50");
  });

  test('shows a dash for a Payee with nothing in the Period', () => {
    expect(payeeTotalText(null, fmt)).toBe('—');
  });
});

describe('payeeCountText', () => {
  test('says what the count is: Transactions in the Period', () => {
    expect(payeeCountText(12)).toBe('12 Transactions in the Period');
  });

  test('uses the singular for one Transaction', () => {
    expect(payeeCountText(1)).toBe('1 Transaction in the Period');
  });
});

function payee(name: string, transactionCount = 0): Payee {
  return { id: `p-${name}`, name, website: null, transactionCount };
}

describe('filterPayees', () => {
  const payees = [payee('Coop'), payee('COOP Pronto'), payee('Migros')];

  test('keeps the Payees whose name contains the query, ignoring case', () => {
    expect(filterPayees(payees, 'coop').map((p) => p.name)).toEqual(['Coop', 'COOP Pronto']);
  });

  test('keeps every Payee when the query is empty or blank', () => {
    expect(filterPayees(payees, '')).toHaveLength(3);
    expect(filterPayees(payees, '   ')).toHaveLength(3);
  });

  test('ignores accents on both sides', () => {
    expect(filterPayees([payee('Café Rose')], 'cafe').map((p) => p.name)).toEqual(['Café Rose']);
  });
});

describe('payeeHref', () => {
  test('links to the Payee', () => {
    expect(payeeHref('p1', { query: '' })).toBe('/payees?payee=p1');
  });

  test('keeps the filter', () => {
    expect(payeeHref('p1', { query: 'café & co' })).toBe('/payees?payee=p1&q=caf%C3%A9+%26+co');
  });

  test('keeps the Period, opening the Payee over it', () => {
    expect(payeeHref('p1', { query: '', period: 'all-time' })).toBe(
      '/payees?payee=p1&period=all-time',
    );
  });

  test('opens the Payee in place of the one selected', () => {
    expect(payeeHref('p2', { payeeId: 'p1', period: 'year-to-date' })).toBe(
      '/payees?payee=p2&period=year-to-date',
    );
  });
});
