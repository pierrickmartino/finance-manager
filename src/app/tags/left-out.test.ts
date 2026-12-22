import { describe, expect, it } from 'vitest';
import { createCategory, createCategoryGroup } from '@/server/services/categories';
import { createTag, getTagReport } from '@/server/services/tags';
import { listTransactions, splitTransaction } from '@/server/services/transactions';
import { linkTransfer, splitLineSide, transactionSide } from '@/server/services/transfers';
import { readTransactionSearch } from '@/app/transactions/search';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { transferSidesLeftOut, unconvertedTagHref } from './left-out';

const t = setupTestDatabase();

/** Last 12 months is 21 Mar 2024 to 20 Mar 2025. */
const TODAY = '2025-03-20';

/** The Transactions the FX notice's link lists, beside the number the notice says. */
async function openNotice(tagId: string) {
  const { leftOut } = await getTagReport(t.ctx, TODAY, 'rolling-12-months', tagId);
  const href = unconvertedTagHref(tagId, leftOut.dates);
  expect(href).toMatch(/^\/transactions\?/);
  const params = Object.fromEntries(new URL(href, 'http://localhost').searchParams);
  const { query } = readTransactionSearch(params, 'apostrophe');
  const page = await listTransactions(t.ctx, query);
  return { count: leftOut.unconvertedCount, ids: page.transactions.map(({ id }) => id).sort() };
}

async function seedEuros() {
  const ca = await seedAccount(t.ctx, 'CA', 'EUR');
  const livret = await seedAccount(t.ctx, 'Livret', 'EUR');
  const group = await createCategoryGroup(t.ctx, { name: 'Home', type: 'expense' });
  const works = await createCategory(t.ctx, { groupId: group.id, name: 'Works' });
  const tag = await createTag(t.ctx, 'Renovation');
  return { ca, livret, works, tag, tagged: { tagIds: [tag.id] } };
}

describe('the link to the Transactions a Tag total leaves out for want of an FX rate', () => {
  it('opens those of the Period, one where only a Split line carries the Tag included', async () => {
    const { ca, works, tag, tagged } = await seedEuros();
    const [, whole, split] = await seedClassified(t.ctx, ca, [
      { bookingDate: '2024-03-20', amountMinor: -100, classify: tagged },
      { bookingDate: '2024-03-21', amountMinor: -200, classify: tagged },
      { bookingDate: '2024-06-01', amountMinor: -3000 },
      { bookingDate: '2024-06-02', amountMinor: -400 },
      { bookingDate: '2025-03-21', amountMinor: -500, classify: tagged },
    ]);
    await splitTransaction(t.ctx, split!, [
      { amountMinor: -1000, categoryId: works.id, tagIds: [tag.id] },
      { amountMinor: -2000, categoryId: works.id },
    ]);

    expect(await openNotice(tag.id)).toEqual({ count: 2, ids: [whole!, split!].sort() });
  });

  it('leaves out tagged Transfer sides, a whole Transaction or a Split line', async () => {
    const { ca, livret, works, tag, tagged } = await seedEuros();
    const [moved, lineOnly, allLines, billAndSaving] = await seedClassified(t.ctx, ca, [
      { bookingDate: '2024-06-01', amountMinor: -1000, classify: tagged },
      { bookingDate: '2024-06-02', amountMinor: -3000 },
      { bookingDate: '2024-06-03', amountMinor: -5000, classify: tagged },
      { bookingDate: '2024-06-04', amountMinor: -7000, classify: tagged },
    ]);
    const credits = await seedClassified(t.ctx, livret, [
      { bookingDate: '2024-06-01', amountMinor: 1000 },
      { bookingDate: '2024-06-02', amountMinor: 2000 },
      { bookingDate: '2024-06-03', amountMinor: 4000 },
      { bookingDate: '2024-06-03', amountMinor: 1000 },
      { bookingDate: '2024-06-04', amountMinor: 6000 },
    ]);
    const splitInTwo = async (id: string, first: number, second: number, tagIds?: string[]) =>
      (
        await splitTransaction(t.ctx, id, [
          { amountMinor: first, categoryId: works.id, tagIds },
          { amountMinor: second, categoryId: works.id },
        ])
      ).splitLines.map((line) => splitLineSide(line.id));
    // Only its Transfer line carries the Tag; then both lines are Transfers; then one is a bill.
    const [taggedLine] = await splitInTwo(lineOnly!, -2000, -1000, [tag.id]);
    const [firstLine, secondLine] = await splitInTwo(allLines!, -4000, -1000);
    const [savingLine] = await splitInTwo(billAndSaving!, -6000, -1000);
    const debits = [transactionSide(moved!), taggedLine!, firstLine!, secondLine!, savingLine!];
    for (const [index, debit] of debits.entries()) {
      await linkTransfer(t.ctx, { sides: [debit, transactionSide(credits[index]!)] });
    }

    expect(await openNotice(tag.id)).toEqual({ count: 1, ids: [billAndSaving!] });
  });
});

describe('transferSidesLeftOut', () => {
  it('says how many tagged Transfer sides are not counted', () => {
    expect(transferSidesLeftOut(1)).toBe('1 tagged Transfer side is not counted.');
    expect(transferSidesLeftOut(3)).toBe('3 tagged Transfer sides are not counted.');
  });
});
