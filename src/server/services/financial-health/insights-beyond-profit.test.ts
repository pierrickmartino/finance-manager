import { describe, expect, it } from 'vitest';
import { openDrill, originOf } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { indicatorOf, readHealth } from '@test/support/financial-health';
import {
  BEFORE,
  firedIn,
  insightOf,
  NOW,
  reasonOf,
  rulesOf,
  setupInsightHousehold,
  SINCE_BEFORE,
  TWO_YEARS_AGO,
  type CategoryName,
  type Row,
} from '@test/support/insights';
import { openTestAccount } from '@test/support/tax';
import { monthIndex, monthStart } from '@/lib/dates';
import type { FinancialHealth } from '@/lib/financial-health/indicator';
import { presetPeriod } from '@/lib/analytics/period';
import { textWords } from '@/lib/financial-health/words';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import { loadFinancialHealth } from '.';

/**
 * Financial health's Financial insights (GLOSSARY, ADR-0062) on Liquid assets, Mortgages, what
 * moved cash and Net worth, and Categories over a year: each rule at its threshold and one centime
 * on either side of it.
 */

const t = setupTestDatabase();
const fmt = createFormatter(DEFAULT_DISPLAY_SETTINGS);
const { seed, seedHome, seedInterest } = setupInsightHousehold(t);

/** The first day of each of the last `count` complete months, May 2025 being the one running. */
const lastMonths = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => monthStart(monthIndex('2025-05-01') - count + index));

/** CHF 1'000.00 of Expense in each of the last `count` complete months, and `leftMinor` today. */
const seedCoverage = (leftMinor: number, count = 12) =>
  seed([
    [lastMonths(count)[0]!, 'salary', count * 100_000 + leftMinor],
    ...lastMonths(count).map((day): Row => [day, 'groceries', -100_000]),
  ]);

const coverageRules = (health: FinancialHealth) =>
  firedIn(health).filter((rule) => rule === 'FH-006' || rule === 'FH-013');

describe('FH-006 and FH-013, limited or high Liquid asset coverage', () => {
  it.each([
    ['one centime under 3 months', 299_999, ['FH-006']],
    ['3 months', 300_000, []],
    ['one centime over 3 months', 300_001, []],
    ['one centime under 12 months', 1_199_999, []],
    ['12 months', 1_200_000, []],
    ['one centime over 12 months', 1_200_001, ['FH-013']],
  ])('at %s', async (_, leftMinor, rules) => {
    await seedCoverage(leftMinor);

    expect(coverageRules(await readHealth(t.ctx))).toEqual(rules);
  });

  it('states Liquid assets, the months and the average Expense they are read on', async () => {
    await seedCoverage(250_000);

    const health = await readHealth(t.ctx);
    const insight = insightOf(health, 'FH-006');

    expect(insight).toMatchObject({
      dimension: 'liquidity',
      title: 'Limited liquid asset coverage',
      assessment: 'toWatch',
      chfAtStake: 250_000,
    });
    expect(textWords(insight.message, fmt)).toBe(
      "Liquid assets of CHF 2'500 would cover 2.5 months of Expense, at CHF 1'000 a month on average (last 12 complete months).",
    );
    expect(textWords(insight.condition, fmt)).toBe('Liquid asset coverage is under 3.0 months.');
    expect(indicatorOf(health, 'liquidAssetCoverage').assessment).toBe('toWatch');
  });

  it('is neutral when high, whatever the Period, and Partial on 6 to 11 months', async () => {
    await seedCoverage(3_000_000, 6);

    const { health } = await loadFinancialHealth(t.ctx, { kind: 'custom', from: '2025-05-10' });
    const insight = insightOf((await health)!, 'FH-013');

    expect(insight).toMatchObject({
      title: 'High liquid asset coverage',
      assessment: 'neutral',
      confidence: { level: 'partial' },
    });
    expect(textWords(insight.condition, fmt)).toBe('Liquid asset coverage is over 12.0 months.');
  });

  it('are not checked under 6 complete months', async () => {
    await seedCoverage(100_000, 5);

    const health = await readHealth(t.ctx);

    expect(coverageRules(health)).toEqual([]);
    for (const rule of ['FH-006', 'FH-013'])
      expect(reasonOf(health, rule)).toBe(
        'It needs at least 6 complete months of Transactions: there are 5.',
      );
  });
});

describe('FH-009, Mortgage interest exposure', () => {
  /** The last 12 months' Profit, against CHF 8'000.00 a year for one more point. */
  const seedProfit = async (profitMinor: number, first = TWO_YEARS_AGO) => {
    await seed([first, [NOW, 'salary', 1_200_000 + profitMinor]]);
    await seedInterest(await seedHome());
  };

  it.each([
    ['one centime under what a point costs', 799_999, true],
    ['what a point costs', 800_000, false],
    ['one centime over it', 800_001, false],
    ['one centime', 1, true],
  ])('with a Profit of %s', async (_, profit, isFired) => {
    await seedProfit(profit);

    const health = await readHealth(t.ctx);

    expect(firedIn(health).includes('FH-009')).toBe(isFired);
    expect(reasonOf(health, 'FH-009')).toBeUndefined();
  });

  it('gives the cost, the Profit and the part in SARON Tranches, whatever the Period', async () => {
    await seedProfit(500_000);

    const { health } = await loadFinancialHealth(t.ctx, { kind: 'custom', from: '2025-05-10' });
    const read = (await health)!;
    const insight = insightOf(read, 'FH-009');

    expect(insight).toMatchObject({
      dimension: 'debt',
      title: 'Mortgage interest exposure',
      assessment: 'toWatch',
      chfAtStake: 800_000,
      indicatorIds: ['rateHeadroom', 'interestSensitivity'],
    });
    expect(insight.assumptions).toContain(
      'It assumes the whole Outstanding balance is repriced at once.',
    );
    expect(insight.assumptions).toContain('It is not an affordability check.');
    expect(textWords(insight.message, fmt)).toBe(
      "One more percentage point on every Mortgage would cost CHF 8'000 a year, against a Profit of CHF 5'000 over the last 12 months. CHF 300'000 of the Outstanding balance, or 37.5%, is in SARON Tranches today.",
    );
    expect(textWords(insight.condition, fmt)).toBe(
      'The Rate headroom is under 1.0 percentage points: one more point costs more than the Profit of the last 12 months, when that is above zero.',
    );
    expect(indicatorOf(read, 'rateHeadroom').assessment).toBe('toWatch');
  });

  it.each([
    ['zero', 0],
    ['negative', -1],
  ])('is not checked with a Profit that is %s', async (word, profit) => {
    await seedProfit(profit);

    const health = await readHealth(t.ctx);

    expect(firedIn(health)).not.toContain('FH-009');
    expect(reasonOf(health, 'FH-009')).toBe(`Profit over the last 12 months is ${word}.`);
  });

  it('is not checked when the Rate stress test withholds the Profit', async () => {
    await seedProfit(500_000, SINCE_BEFORE);

    const health = await readHealth(t.ctx);

    expect(firedIn(health)).not.toContain('FH-009');
    expect(reasonOf(health, 'FH-009')).toMatch(/^The Rate stress test withholds it: /);
  });

  it('has nothing to check with no Mortgage', async () => {
    await seed([TWO_YEARS_AGO, [NOW, 'salary', 100_000]]);

    const health = await readHealth(t.ctx);

    expect(firedIn(health)).not.toContain('FH-009');
    expect(reasonOf(health, 'FH-009')).toBeUndefined();
  });
});

describe('FH-010, Capital-driven negative cash flow', () => {
  it.each([
    ['a Net cash flow one centime under zero', [400_000, -400_001, 0], true],
    ['a Net cash flow of zero', [400_000, -400_000, 0], false],
    ['nothing left without Capital', [400_000, -1, -400_000], true],
    ['one centime missing without Capital', [400_000, -1, -400_001], false],
    ['a Profit of one centime', [1, -2, 0], true],
    ['a Profit of zero', [0, -2, 1], false],
  ])('with %s', async (_, [profit, capital, unclassified], isFired) => {
    await seed([
      SINCE_BEFORE,
      [NOW, 'salary', 1_000_000],
      [NOW, 'groceries', profit! - 1_000_000],
      [NOW, 'gift', capital!],
      [NOW, null, unclassified!],
    ]);

    expect(firedIn(await readHealth(t.ctx)).includes('FH-010')).toBe(isFired);
  });

  it('gives Net cash flow with and without Capital', async () => {
    await seed([
      SINCE_BEFORE,
      [NOW, 'salary', 1_000_000],
      [NOW, 'groceries', -600_000],
      [NOW, 'gift', -500_000],
    ]);

    const health = await readHealth(t.ctx);
    const insight = insightOf(health, 'FH-010');

    expect(insight).toMatchObject({
      dimension: 'wealth',
      title: 'Capital-driven negative cash flow',
      assessment: 'neutral',
      chfAtStake: 100_000,
    });
    expect(textWords(insight.message, fmt)).toBe(
      "Net cash flow was CHF -1'000 over the Period, with a Profit of CHF 4'000 and Capital of CHF -5'000. Without Capital it would be CHF 4'000.",
    );
    expect(textWords(insight.condition, fmt)).toBe(
      'Profit is positive and Net cash flow negative, and Net cash flow would be zero or more without Capital.',
    );
  });
});

describe('FH-011, Material balance changes', () => {
  /** Net worth opens at CHF 10'000.00; an Account opened within the Period holds `openedWith`. */
  const seedOpened = async (openedWith: number) => {
    await seed([[BEFORE, 'salary', 1_000_000]]);
    await openTestAccount(t.ctx, 'New', { openingBalanceMinor: openedWith, openingDate: NOW });
  };

  it.each([
    ['one centime over 5%', 50_001, true],
    ['5%', 50_000, false],
    ['5% the other way', -50_000, false],
    ['one centime over 5% the other way', -50_001, true],
  ])('with Other balance changes at %s of opening Net worth', async (_, opened, isFired) => {
    await seedOpened(opened);

    expect(firedIn(await readHealth(t.ctx)).includes('FH-011')).toBe(isFired);
  });

  it('gives their amount and share, and calls them no error', async () => {
    await seedOpened(-200_000);

    const insight = insightOf(await readHealth(t.ctx), 'FH-011');

    expect(insight).toMatchObject({
      dimension: 'wealth',
      title: 'Material balance changes',
      assessment: 'neutral',
      chfAtStake: 200_000,
    });
    const words = textWords(insight.message, fmt);
    expect(words).toBe(
      "Other balance changes came to CHF -2'000 over the Period, or 20.0% of the CHF 10'000 Net worth opened with. They are what Net cash flow, the FX effect and the Valuation effect leave of the Change in Net worth.",
    );
    expect(textWords(insight.condition, fmt)).toBe(
      'Other balance changes, either way, are over 5.0% of a positive opening Net worth.',
    );
    expect([words, ...insight.assumptions].join(' ')).not.toMatch(/error|mistake|wrong/i);
  });

  it.each([
    ['zero', [[BEFORE, null, 1]]],
    ['negative', []],
  ] satisfies [string, Row[]][])(
    'is not checked with an opening Net worth that is %s',
    async (word, rows) => {
      await seed([SINCE_BEFORE, ...rows, [NOW, 'salary', 100_000]]);

      const health = await readHealth(t.ctx);

      expect(firedIn(health)).not.toContain('FH-011');
      expect(reasonOf(health, 'FH-011')).toBe(`Net worth at the end of 19 Feb 2025 is ${word}.`);
    },
  );
});

describe('FH-014, Significant Category increase', () => {
  const YEAR_BEFORE = '2024-05-20';
  const THIS_YEAR = '2024-05-21';
  /** Each Category's Expense over the 12 months before, then over the last 12. */
  const seedYears = (years: Partial<Record<CategoryName, [before: number, now: number]>>) =>
    seed([
      TWO_YEARS_AGO,
      ...Object.entries(years).flatMap(([name, [before, now]]): Row[] => [
        [YEAR_BEFORE, name as CategoryName, -before],
        [THIS_YEAR, name as CategoryName, -now],
      ]),
    ]);

  it.each([
    ['20%', 1_000_000, 1_200_000, false],
    ['one centime over 20%', 1_000_000, 1_200_001, true],
    ["CHF 1'000", 100_000, 200_000, false],
    ["one centime over CHF 1'000", 100_000, 200_001, true],
    ['nothing before', 0, 1_000_000, false],
    ['a small amount before', 1_000, 1_000_000, true],
  ])('with a rise of %s', async (_, before, now, isFired) => {
    await seedYears({ groceries: [before, now] });

    expect(firedIn(await readHealth(t.ctx)).includes('FH-014')).toBe(isFired);
  });

  it('names three Categories at most, the largest rise first, each with its data', async () => {
    await seedYears({
      groceries: [1_000_000, 1_250_000],
      restaurants: [10_000, 410_000],
      travel: [500_000, 1_000_000],
      tax: [1_000_000, 1_210_000],
      interest: [900_000, 100_000],
    });

    const read = await readHealth(t.ctx, 'rolling-30-days');
    const insight = insightOf(read, 'FH-014');

    expect(read.insights.filter(({ rule }) => rule === 'FH-014')).toHaveLength(1);
    expect(insight).toMatchObject({
      dimension: 'spendingStructure',
      title: 'Significant Category increase',
      assessment: 'neutral',
      chfAtStake: 1_150_000,
      confidence: { level: 'complete' },
    });
    expect(textWords(insight.message, fmt)).toBe(
      "Expense rose in Living › Travel by CHF 5'000 (100.0%), from CHF 5'000 to CHF 10'000; in Living › Restaurants by CHF 4'000, from CHF 100 to CHF 4'100; in Living › Groceries by CHF 2'500 (25.0%), from CHF 10'000 to CHF 12'500. This compares the last 12 months with the 12 before (vs 22 May 2023 – 20 May 2024). 4 Categories meet the condition: these rose most.",
    );
    expect(textWords(insight.condition, fmt)).toBe(
      "An Expense Category rises by over 20.0% and over CHF 1'000 in a year.",
    );
    expect(insight.links.map(({ label }) => label)).toEqual([
      'See the data behind Living › Travel',
      'See the data behind Living › Restaurants',
      'See the data behind Living › Groceries',
    ]);
    expect((await openDrill(t.ctx, insight.links[0]!.href)).total).toBe(2);
    expect(originOf(insight.links[0]!.href)).toEqual({
      kind: 'financialHealth',
      period: presetPeriod('rolling-30-days'),
    });
  });

  it('is not checked when the Transactions do not cover the 12 months before', async () => {
    await seed([
      ['2024-01-01', 'groceries', -100_000],
      [NOW, 'groceries', -900_000],
    ]);

    const health = await readHealth(t.ctx);

    expect(firedIn(health)).not.toContain('FH-014');
    expect(reasonOf(health, 'FH-014')).toBe('Not compared: Transactions start 1 Jan 2024.');
  });

  it('is Partial for what casts doubt on either 12 months', async () => {
    await seedYears({ groceries: [1_000_000, 1_500_000] });
    await seed([['2023-08-01', null, -500_000]]);

    const { confidence } = insightOf(await readHealth(t.ctx), 'FH-014');

    expect(confidence.level).toBe('partial');
    expect(confidence.reasons[0]!.text).toContain('Unclassified');
  });

  it('stands beside a Significant Expense increase', async () => {
    await seed([
      TWO_YEARS_AGO,
      ['2023-08-01', 'salary', 2_000_000],
      ['2023-08-01', 'groceries', -1_000_000],
      [NOW, 'salary', 3_000_000],
      [NOW, 'groceries', -1_500_000],
    ]);

    const rules = rulesOf(await readHealth(t.ctx, 'rolling-12-months'));

    expect(rules).toEqual(expect.arrayContaining(['FH-005', 'FH-014']));
  });
});
