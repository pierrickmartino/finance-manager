import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, seedAccount, seedEarlyStart } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import type { Period } from '@/lib/analytics/period';
import { getRateStatus } from '@/server/services/fx';

/**
 * Analytics' EUR FX rate Card (GLOSSARY: EUR FX rate Card; spec #427, tickets #428 and #429): the
 * FX rate of EUR in CHF per 1 EUR over the Period, a point per ECB publication day, its start, its
 * end and the change between them; when the rates are Stale, why; with no rate in the Period, empty.
 */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

/** From Saturday 1 March 2025, a day the ECB publishes nothing. */
const FROM_A_SATURDAY: Period = { kind: 'custom', from: '2025-03-01' };

/**
 * Today is Saturday 22 March 2025, with no rate of its own. The ECB published 0.9350 on Thursday
 * 27 February, 0.94 on Friday 28 February, 0.9412 on Monday 3 March and 0.9306 on Friday 21
 * March. Transactions reach back to 2020, so the Period is not cut to the data.
 */
async function eurRatesOverMarch(): Promise<void> {
  fixToday('2025-03-22');
  await seedEarlyStart(t.ctx, await seedAccount(t.ctx, 'UBS'));
  await seedEurRates(t.ctx, [
    ['2025-02-27', '0.9350'],
    ['2025-02-28', '0.94'],
    ['2025-03-03', '0.9412'],
    ['2025-03-21', '0.9306'],
  ]);
}

describe('EUR FX rate', () => {
  it('draws a point on each publication day in the Period, and on no other', async () => {
    await eurRatesOverMarch();

    const card = await loadSection(t.ctx, FROM_A_SATURDAY, 'eurFxRate');

    expect(card.name).toBe('EUR FX rate');
    expect(card.points).toEqual([
      { date: '2025-03-03', rate: '0.9412' },
      { date: '2025-03-21', rate: '0.9306' },
    ]);
  });

  it('starts at Friday’s rate when the Period starts on a Saturday', async () => {
    await eurRatesOverMarch();

    const card = await loadSection(t.ctx, FROM_A_SATURDAY, 'eurFxRate');

    expect(card.start).toEqual({ date: '2025-02-28', rate: '0.94' });
  });

  it('ends at the newest earlier rate, with its date, when today has none', async () => {
    await eurRatesOverMarch();

    const card = await loadSection(t.ctx, FROM_A_SATURDAY, 'eurFxRate');

    expect(card.end).toEqual({ date: '2025-03-21', rate: '0.9306' });
  });

  it('states the change as end ÷ start − 1, exact to the decimal text', async () => {
    await eurRatesOverMarch();

    const card = await loadSection(t.ctx, FROM_A_SATURDAY, 'eurFxRate');

    // 0.9306 ÷ 0.94 − 1 is exactly −0.01; in floating point it would be −0.010000000000000009.
    expect(card.change).toBe(-0.01);
  });

  it('is read over the page’s Period', async () => {
    await eurRatesOverMarch();

    const card = await loadSection(t.ctx, FROM_A_SATURDAY, 'eurFxRate');

    expect(card.reading.from).toBe('2025-03-01');
    expect(card.isPinned).toBe(false);
    // Its date axis: the Period's first day to today.
    expect([card.from, card.to]).toEqual(['2025-03-01', '2025-03-22']);
  });

  it('carries no Stale reason while the rates are fresh', async () => {
    // Fetched today, through Friday's rate.
    await eurRatesOverMarch();

    const card = await loadSection(t.ctx, FROM_A_SATURDAY, 'eurFxRate');

    expect(card.staleReason).toBeNull();
  });

  it('carries the FX rate status’s Stale reason when the rates are Stale', async () => {
    await eurRatesOverMarch();
    // Ten days on, the newest rate, of Friday 21 March, is too old.
    fixToday('2025-04-01');

    const card = await loadSection(t.ctx, FROM_A_SATURDAY, 'eurFxRate');

    expect(card.staleReason).toBe('The newest FX rate is from 2025-03-21');
    expect(card.staleReason).toBe((await getRateStatus(t.ctx)).staleReason);
  });

  it('is empty, with no points, start, end or change, when no rate is in effect in the Period', async () => {
    fixToday('2025-03-22');
    await seedEarlyStart(t.ctx, await seedAccount(t.ctx, 'UBS'));

    const card = await loadSection(t.ctx, FROM_A_SATURDAY, 'eurFxRate');

    expect(card).toMatchObject({ isEmpty: true, points: [], start: null, end: null, change: null });
  });

  it('starts at the first rate in the Period, with its date, when none is in effect on its first day', async () => {
    fixToday('2025-03-22');
    await seedEarlyStart(t.ctx, await seedAccount(t.ctx, 'UBS'));
    await seedEurRates(t.ctx, [
      ['2025-03-03', '0.9412'],
      ['2025-03-21', '0.9306'],
    ]);

    const card = await loadSection(t.ctx, FROM_A_SATURDAY, 'eurFxRate');

    expect(card.start).toEqual({ date: '2025-03-03', rate: '0.9412' });
    expect(card.points[0]).toEqual({ date: '2025-03-03', rate: '0.9412' });
  });

  it('pinned, reads over its own Card Period while the page reads another', async () => {
    await eurRatesOverMarch();
    const pins = { 'eur-fx-rate': 'rolling-30-days' } as const;

    const card = await loadSection(t.ctx, FROM_A_SATURDAY, 'eurFxRate', pins);

    expect(card.isPinned).toBe(true);
    expect(card.periodName).toBe('Last 30 days');
    // The last 30 days to Saturday 22 March start on Friday 21 February, before the page's 1 March.
    expect(card.reading.from).toBe('2025-02-21');
    expect([card.from, card.to]).toEqual(['2025-02-21', '2025-03-22']);
    expect(card.points.map((point) => point.date)).toEqual([
      '2025-02-27',
      '2025-02-28',
      '2025-03-03',
      '2025-03-21',
    ]);
    // The pin rides back with the page, as every Drill-down's way back does.
    expect(card.reading.page).toEqual({ period: FROM_A_SATURDAY, cardPeriods: pins });
  });

  it('unpinned, follows the page’s Period when another Card is pinned', async () => {
    await eurRatesOverMarch();

    const card = await loadSection(t.ctx, FROM_A_SATURDAY, 'eurFxRate', {
      'income-vs-expense': 'rolling-30-days',
    });

    expect(card.isPinned).toBe(false);
    expect(card.periodName).toBeNull();
    expect(card.reading.from).toBe('2025-03-01');
  });
});
