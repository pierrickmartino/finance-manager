import { describe, expect, it } from 'vitest';
import { unconvertedUrl } from '@/lib/reporting/drill-link';
import { listCellTransactions } from '@/server/services/reporting';
import { createTag } from '@/server/services/tags';
import { listTransactions, splitTransaction } from '@/server/services/transactions';
import { linkTransfer, splitLineSide, transactionSide } from '@/server/services/transfers';
import { readTransactionSearch } from '@/app/transactions/search';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { expenseCategory, reportOf } from '@test/support/tags';
import { transferSidesLeftOut, unconvertedTagHref } from './left-out';

const t = setupTestDatabase();

/** The Transactions a link to the Transactions list opens, by id. */
async function idsListedAt(href: string): Promise<string[]> {
  expect(href).toMatch(/^\/transactions\?/);
  const params = Object.fromEntries(new URL(href, 'http://localhost').searchParams);
  const { query } = readTransactionSearch(params, 'apostrophe');
  const page = await listTransactions(t.ctx, query);
  return page.transactions.map(({ id }) => id).sort();
}

/** The Transactions the FX notice's link lists, beside the number the notice says. */
async function openNotice(tagId: string) {
  const { leftOut } = await reportOf(t.ctx, tagId, 'rolling-12-months');
  return {
    count: leftOut.unconvertedCount,
    ids: await idsListedAt(unconvertedTagHref(tagId, leftOut.dates)),
  };
}

/** The same for the FX notice on the Drill-down of the Tag's total, or of its money out or in. */
async function openDrillNotice(tagId: string, figure: 'total' | 'out' | 'in') {
  const { queries } = await reportOf(t.ctx, tagId, 'rolling-12-months');
  const page = await listCellTransactions(t.ctx, queries[figure], {});
  return {
    count: page.unconvertedCount,
    ids: await idsListedAt(unconvertedUrl(queries[figure], {}, page.span)),
  };
}

async function seedEuros() {
  const ca = await seedAccount(t.ctx, 'CA', 'EUR');
  const livret = await seedAccount(t.ctx, 'Livret', 'EUR');
  const works = await expenseCategory(t.ctx);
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

describe('the link from a Tag’s Drill-down to the Transactions it leaves out', () => {
  it('opens those the total, the money out and the money in each leave out, no Transfer side', async () => {
    const { ca, livret, tag, tagged } = await seedEuros();
    const [bill, refund, moved] = await seedClassified(t.ctx, ca, [
      { bookingDate: '2024-06-01', amountMinor: -3000, classify: tagged },
      { bookingDate: '2024-06-02', amountMinor: 500, classify: tagged },
      { bookingDate: '2024-06-03', amountMinor: -1000, classify: tagged },
    ]);
    const [saved] = await seedClassified(t.ctx, livret, [
      { bookingDate: '2024-06-03', amountMinor: 1000, classify: tagged },
    ]);
    await linkTransfer(t.ctx, { sides: [transactionSide(moved!), transactionSide(saved!)] });

    expect(await openDrillNotice(tag.id, 'total')).toEqual({
      count: 2,
      ids: [bill!, refund!].sort(),
    });
    expect(await openDrillNotice(tag.id, 'out')).toEqual({ count: 1, ids: [bill!] });
    expect(await openDrillNotice(tag.id, 'in')).toEqual({ count: 1, ids: [refund!] });
  });
});

describe('transferSidesLeftOut', () => {
  it('says how many tagged Transfer sides are not counted', () => {
    expect(transferSidesLeftOut(1)).toBe('1 tagged Transfer side is not counted.');
    expect(transferSidesLeftOut(3)).toBe('3 tagged Transfer sides are not counted.');
  });
});
