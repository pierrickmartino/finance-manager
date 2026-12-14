import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createAccount } from '../accounts';
import { createBank } from '../banks';
import { addTranche, createMortgage, type TrancheInput } from '../mortgages';
import { createManualTransaction } from '../transactions/manual';
import { listAttentionItems, markAttentionSeen, type AttentionItem } from '.';

const t = setupTestDatabase();

const TODAY = '2025-12-14';

/** A Mortgage named `mortgageName` with one Tranche, in a loan Account named `trancheName`. */
async function seedTranche(
  mortgageName: string,
  trancheName: string,
  terms: Partial<TrancheInput> = {},
): Promise<{ mortgageId: string; accountId: string; trancheId: string }> {
  const bank = await createBank(t.ctx, { name: `${trancheName} bank` });
  const account = await createAccount(t.ctx, {
    bankId: bank.id,
    name: trancheName,
    kind: 'loan',
    currency: 'CHF',
    openingBalanceMinor: -40_000_000,
    openingDate: '2020-01-01',
  });
  const mortgage = await createMortgage(t.ctx, { name: mortgageName });
  const tranche = await addTranche(t.ctx, mortgage.id, {
    accountId: account.id,
    rateType: 'fixed',
    rateBasisPoints: 150,
    startDate: '2020-01-01',
    maturityDate: '2030-01-01',
    amountBorrowedMinor: 40_000_000,
    ...terms,
  });
  return { mortgageId: mortgage.id, accountId: account.id, trancheId: tranche.id };
}

/** Repays the Tranche in full on `date`, leaving its balance at zero. */
async function repayInFull(accountId: string, date: string): Promise<void> {
  await createManualTransaction(t.ctx, {
    accountId,
    bookingDate: date,
    amountMinor: 40_000_000,
    description: 'Refinancing',
  });
}

type TrancheItem = Extract<AttentionItem, { kind: 'maturing' | 'matured' }>;

/** The Tranche items listed on `today`, without the other kinds. */
async function trancheItems(today: string): Promise<TrancheItem[]> {
  const items = await listAttentionItems(t.ctx, { today });
  return items.filter(
    (item): item is TrancheItem => item.kind === 'maturing' || item.kind === 'matured',
  );
}

describe('Maturing Tranche item', () => {
  it('lists a Tranche from six months before its Maturity date, linking to its Mortgage page', async () => {
    const { mortgageId, trancheId } = await seedTranche('Lake house', 'Fixed 5y', {
      maturityDate: '2026-06-14',
    });

    expect(await trancheItems(TODAY)).toEqual([
      {
        kind: 'maturing',
        subject: trancheId,
        trancheName: 'Fixed 5y',
        mortgageName: 'Lake house',
        maturityDate: '2026-06-14',
        href: `/mortgages/${mortgageId}`,
        tone: 'warning',
        key: JSON.stringify(['maturing', trancheId]),
        unread: true,
      },
    ]);
  });

  it('lists nothing a day earlier than six months before the Maturity date', async () => {
    await seedTranche('Lake house', 'Fixed 5y', { maturityDate: '2026-06-15' });

    expect(await trancheItems(TODAY)).toEqual([]);
  });

  it('caps six months back at the month end, from 31 August to 28 February', async () => {
    await seedTranche('Lake house', 'Fixed 5y', { maturityDate: '2026-08-31' });

    expect(await trancheItems('2026-02-27')).toEqual([]);
    expect((await trancheItems('2026-02-28')).map((item) => item.kind)).toEqual(['maturing']);
  });

  it('still lists the Tranche as Maturing on its Maturity date', async () => {
    await seedTranche('Lake house', 'Fixed 5y', { maturityDate: TODAY });

    expect((await trancheItems(TODAY)).map((item) => item.kind)).toEqual(['maturing']);
  });

  it('lists nothing once the Tranche is repaid to zero', async () => {
    const { accountId } = await seedTranche('Lake house', 'Fixed 5y', {
      maturityDate: '2026-03-01',
    });
    await repayInFull(accountId, '2025-12-10');

    expect(await trancheItems(TODAY)).toEqual([]);
  });

  it('lists several Tranches, soonest Maturity date first', async () => {
    await seedTranche('Lake house', 'Later', { maturityDate: '2026-05-01' });
    await seedTranche('City flat', 'Sooner', { maturityDate: '2026-02-01' });

    expect((await trancheItems(TODAY)).map((item) => item.trancheName)).toEqual([
      'Sooner',
      'Later',
    ]);
  });
});

describe('Matured Tranche item', () => {
  it('lists a Tranche the day after its Maturity date with a balance left', async () => {
    const { mortgageId, trancheId } = await seedTranche('Lake house', 'Fixed 5y', {
      maturityDate: '2025-12-13',
    });

    expect(await trancheItems(TODAY)).toEqual([
      {
        kind: 'matured',
        subject: trancheId,
        trancheName: 'Fixed 5y',
        mortgageName: 'Lake house',
        maturityDate: '2025-12-13',
        href: `/mortgages/${mortgageId}`,
        tone: 'warning',
        key: JSON.stringify(['matured', trancheId]),
        unread: true,
      },
    ]);
  });

  it('goes away once the Tranche is repaid to zero', async () => {
    const { accountId } = await seedTranche('Lake house', 'Fixed 5y', {
      maturityDate: '2025-06-30',
    });
    expect((await trancheItems(TODAY)).map((item) => item.kind)).toEqual(['matured']);

    await repayInFull(accountId, TODAY);

    expect(await trancheItems(TODAY)).toEqual([]);
  });

  it('is unread until the bell is opened, and read after', async () => {
    await seedTranche('Lake house', 'Fixed 5y', { maturityDate: '2025-06-30' });

    await markAttentionSeen(t.ctx, { today: TODAY });

    expect((await trancheItems(TODAY)).map((item) => item.unread)).toEqual([false]);
  });

  it('is unread again when it turns from Maturing into Matured', async () => {
    await seedTranche('Lake house', 'Fixed 5y', { maturityDate: TODAY });
    await markAttentionSeen(t.ctx, { today: TODAY });

    const items = await trancheItems('2025-12-15');

    expect(items.map(({ kind, unread }) => ({ kind, unread }))).toEqual([
      { kind: 'matured', unread: true },
    ]);
  });
});

describe('Tranche with no Maturity date', () => {
  it('is never listed, however long it runs', async () => {
    await seedTranche('Lake house', 'SARON', {
      rateType: 'saron',
      rateBasisPoints: 80,
      maturityDate: null,
    });

    expect(await trancheItems(TODAY)).toEqual([]);
    expect(await trancheItems('2099-12-31')).toEqual([]);
  });
});
