import { describe, expect, test } from 'vitest';
import type { Payee } from '@/server/services/payees';
import { mergeConfirmations } from './edits';

function payee(id: string, transactionCount: number): Payee {
  return { id, name: id, website: null, transactionCount };
}

describe('mergeConfirmations', () => {
  test('names the target and how many Transactions move, for every other Payee', () => {
    const coop = payee('Coop', 3);
    expect(mergeConfirmations(coop, [coop, payee('Migros', 9), payee('Denner', 0)])).toEqual({
      Migros: 'Move 3 Transactions of "Coop" to Migros and delete "Coop"?',
      Denner: 'Move 3 Transactions of "Coop" to Denner and delete "Coop"?',
    });
  });
});
