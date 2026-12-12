import { describe, expect, test } from 'vitest';
import type { Payee } from '@/server/services/payees';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import {
  filterPayees,
  payeeCountText,
  payeeHref,
  payeesByInitial,
  payeeTotalText,
  selectPayee,
} from './view';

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
  test('says what the tile’s bare count is: Transactions in the Period', () => {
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

describe('selectPayee', () => {
  const payees = [payee('Coop'), payee('Migros'), payee('SBB')];
  const visible = [payees[1]!, payees[2]!];

  test('returns the Payee the URL names, even when the filter hides it', () => {
    expect(selectPayee(payees, visible, 'p-Coop')?.name).toBe('Coop');
  });

  test('falls back to the first shown Payee', () => {
    expect(selectPayee(payees, visible, undefined)?.name).toBe('Migros');
    expect(selectPayee(payees, visible, 'p-gone')?.name).toBe('Migros');
  });

  test('returns nothing when no Payee is shown', () => {
    expect(selectPayee(payees, [], undefined)).toBeUndefined();
  });
});

describe('payeesByInitial', () => {
  test('sections the Payees by first letter, keeping their order', () => {
    const sections = payeesByInitial([payee('Amazon'), payee('apple'), payee('Coop')]);
    expect(sections.map((s) => [s.initial, s.payees.map((p) => p.name)])).toEqual([
      ['A', ['Amazon', 'apple']],
      ['C', ['Coop']],
    ]);
  });

  test('files an accented initial under its letter and anything else under #', () => {
    const sections = payeesByInitial([payee('7-Eleven'), payee('Écoles'), payee('Ebay')]);
    expect(sections.map((s) => [s.initial, s.payees.map((p) => p.name)])).toEqual([
      ['#', ['7-Eleven']],
      ['E', ['Écoles', 'Ebay']],
    ]);
  });
});

describe('payeeHref', () => {
  test('links to the Payee', () => {
    expect(payeeHref('p1', { query: '' })).toBe('/payees?payee=p1');
  });

  test('keeps the filter', () => {
    expect(payeeHref('p1', { query: 'café & co' })).toBe('/payees?payee=p1&q=caf%C3%A9+%26+co');
  });

  test('keeps the spend order', () => {
    expect(payeeHref('p1', { query: 'coop', sort: 'spend' })).toBe(
      '/payees?payee=p1&q=coop&sort=spend',
    );
  });

  test('keeps the Period, opening the Payee over it', () => {
    expect(payeeHref('p1', { query: '', sort: 'name', period: 'all-time' })).toBe(
      '/payees?payee=p1&period=all-time',
    );
  });

  test('opens the Payee in place of the one selected', () => {
    expect(payeeHref('p2', { payeeId: 'p1', period: 'year-to-date' })).toBe(
      '/payees?payee=p2&period=year-to-date',
    );
  });
});
