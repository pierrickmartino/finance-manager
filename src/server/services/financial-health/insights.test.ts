import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixToday, openDrill, originOf, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { indicatorOf, readHealth } from '@test/support/financial-health';
import { openTestAccount } from '@test/support/tax';
import { presetPeriod } from '@/lib/analytics/period';
import type { FinancialHealth } from '@/lib/financial-health/indicator';
import { textWords } from '@/lib/financial-health/words';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import type { Account } from '../accounts';
import { createCategory, createCategoryGroup } from '../categories';
import { loadFinancialHealth } from '.';

/**
 * Financial health's Financial insights on Profit, Income and Expense (GLOSSARY, ADR-0062). Today
 * is 20 May 2025: Last 90 days starts on 20 February, its Comparison period on 22 November 2024.
 * Each rule is read at its threshold and one centime on either side of it.
 */

const t = setupTestDatabase();
const fmt = createFormatter(DEFAULT_DISPLAY_SETTINGS);

type CategoryName = 'salary' | 'rent' | 'groceries';
type Row = readonly [bookingDate: string, category: CategoryName | null, amountMinor: number];

const BEFORE = '2024-11-22';
const NOW = '2025-03-25';
/** The Transactions reach back to the Comparison period, with nothing in it to compare. */
const SINCE_BEFORE: Row = [BEFORE, null, -1];

let account: Account;
let categoryIds: Record<CategoryName, string>;

beforeEach(async () => {
  fixToday('2025-05-20');
  account = await openTestAccount(t.ctx, 'UBS');
  const { id: pay } = await createCategoryGroup(t.ctx, { name: 'Pay', type: 'income' });
  const { id: living } = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  const category = async (groupId: string, name: string) =>
    (await createCategory(t.ctx, { groupId, name })).id;
  categoryIds = {
    salary: await category(pay, 'Salary'),
    rent: await category(pay, 'Rent received'),
    groceries: await category(living, 'Groceries'),
  };
});

afterEach(() => {
  vi.useRealTimers();
});

const seed = (rows: readonly Row[]) =>
  seedClassified(
    t.ctx,
    account,
    rows
      .filter(([, , amountMinor]) => amountMinor !== 0)
      .map(([bookingDate, category, amountMinor]) => ({
        bookingDate,
        amountMinor,
        ...(category && { classify: { categoryId: categoryIds[category] } }),
      })),
  );

/** The rules that stand on their own, in order, each with those told inside it. */
const rulesOf = ({ insights }: FinancialHealth): string[] =>
  insights.map(({ rule, causes }) =>
    causes.length === 0 ? rule : `${rule} (${causes.map((cause) => cause.rule).join(', ')})`,
  );

/** Every rule that fired, on its own or told inside another. */
const firedIn = ({ insights }: FinancialHealth): string[] =>
  insights.flatMap(({ rule, causes }) => [rule, ...causes.map((cause) => cause.rule)]);

const insightOf = ({ insights }: FinancialHealth, rule: string) => {
  const found = insights
    .flatMap((insight) => [insight, ...insight.causes])
    .find((insight) => insight.rule === rule);
  if (!found) throw new Error(`No Financial insight "${rule}"`);
  return found;
};

const reasonOf = ({ notChecked }: FinancialHealth, rule: string): string | undefined =>
  notChecked.find((unchecked) => unchecked.rule === rule)?.reason.text;

describe('FH-001, Operating deficit', () => {
  it('states a negative Profit with its figures, condition, assumptions and data', async () => {
    await seed([[NOW, 'salary', 100_000], [NOW, 'groceries', -150_000], SINCE_BEFORE]);

    const health = await readHealth(t.ctx);
    const insight = insightOf(health, 'FH-001');

    expect(insight).toMatchObject({
      dimension: 'profitability',
      title: 'Operating deficit',
      assessment: 'toWatch',
      confidence: { level: 'complete', reasons: [] },
      indicatorIds: ['profit'],
      chfAtStake: 50_000,
      assumptions: ['Capital, Transfers and what is still Unclassified are left out.'],
    });
    expect(textWords(insight.message, fmt)).toBe(
      "Expense was CHF 1'500 and Income CHF 1'000, which leaves a Profit of CHF -500 over the Period.",
    );
    expect(textWords(insight.condition, fmt)).toBe('Profit is negative.');
    expect(indicatorOf(health, 'profit').assessment).toBe('toWatch');
    const [link] = insight.links;
    expect(link!.label).toBe('See the data behind Profit');
    expect((await openDrill(t.ctx, link!.href)).sumChfMinor).toBe(-50_000);
    expect(originOf(link!.href)).toEqual({
      kind: 'financialHealth',
      period: presetPeriod('rolling-90-days'),
    });
  });

  it.each([
    [-1, true],
    [0, false],
    [1, false],
  ])('with a Profit of %i centimes: %s', async (profit, isFired) => {
    await seed([SINCE_BEFORE, [NOW, 'salary', 100_000], [NOW, 'groceries', profit - 100_000]]);

    expect(firedIn(await readHealth(t.ctx)).includes('FH-001')).toBe(isFired);
  });
});

describe('FH-002, Low Profit rate', () => {
  it.each([
    ['one centime under zero', -1, false],
    ['zero', 0, true],
    ['one centime under 5%', 49_999, true],
    ['5%', 50_000, false],
  ])('at %s of Profit', async (_, profit, isFired) => {
    await seed([SINCE_BEFORE, [NOW, 'salary', 1_000_000], [NOW, 'groceries', profit - 1_000_000]]);

    expect(firedIn(await readHealth(t.ctx)).includes('FH-002')).toBe(isFired);
  });

  it('says how much of Income stayed', async () => {
    await seed([SINCE_BEFORE, [NOW, 'salary', 1_000_000], [NOW, 'groceries', -960_000]]);

    const insight = insightOf(await readHealth(t.ctx), 'FH-002');

    expect(textWords(insight.message, fmt)).toBe(
      "Profit was 4.0% of Income over the Period: CHF 400 of CHF 10'000.",
    );
    expect(textWords(insight.condition, fmt)).toBe('The Profit rate is from 0.0% to under 5.0%.');
    expect(insight).toMatchObject({ assessment: 'toWatch', chfAtStake: 40_000 });
  });
});

/** A Profit rate of `before` then `now`, both in hundredths of a % of an Income of 10'000.00. */
const seedRates = (before: number, now: number) =>
  seed([
    [BEFORE, 'salary', 1_000_000],
    [BEFORE, 'groceries', before * 100 - 1_000_000],
    [NOW, 'salary', 1_000_000],
    [NOW, 'groceries', now * 100 - 1_000_000],
  ]);

describe('FH-003 and FH-012, the Profit rate falling or rising', () => {
  it.each([
    // 0.3 - 0.27 and 0.29 - 0.26 both come to 0.0299…97: at the threshold all the same.
    [30, 27, ['FH-003']],
    [29, 26, ['FH-003']],
    [30, 27.0001, []],
    [30, 26.9999, ['FH-003']],
    // 0.3 - 0.29 comes to 0.0100…09, and 0.35 - 0.34 to 0.0099…95.
    [29, 30, ['FH-012']],
    [34, 35, ['FH-012']],
    [29, 29.9999, []],
    [29, 30.0001, ['FH-012']],
    [30, 30, []],
  ])('from %d%% to %d%%: %j', async (before, now, rules) => {
    await seedRates(before * 100, now * 100);

    const fired = firedIn(await readHealth(t.ctx));

    expect(fired.filter((rule) => rule === 'FH-003' || rule === 'FH-012')).toEqual(rules);
  });

  it('gives the points, both rates and the Transactions of both stretches', async () => {
    await seedRates(30_00, 27_00);

    const health = await readHealth(t.ctx);
    const insight = insightOf(health, 'FH-003');

    expect(textWords(insight.message, fmt)).toBe(
      'The Profit rate fell by 3.0 percentage points, from 30.0% to 27.0% (vs 22 Nov 2024 – 19 Feb).',
    );
    expect(textWords(insight.condition, fmt)).toBe(
      'The Profit rate falls by 3.0 percentage points or more against the Comparison period.',
    );
    expect(insight.chfAtStake).toBeCloseTo(30_000, 6);
    expect((await openDrill(t.ctx, insight.links[0]!.href)).total).toBe(4);
    expect(indicatorOf(health, 'profitRate').assessment).toBe('toWatch');
  });

  it('is positive when it rises, and marks the Profit rate so', async () => {
    await seedRates(29_00, 30_00);

    const health = await readHealth(t.ctx);

    expect(insightOf(health, 'FH-012')).toMatchObject({
      title: 'Improving profitability',
      assessment: 'positive',
    });
    expect(indicatorOf(health, 'profitRate').assessment).toBe('positive');
    expect(indicatorOf(health, 'profit').assessment).toBe('neutral');
  });

  it('leaves the Profit rate to watch when it rises but stays low', async () => {
    await seedRates(1_00, 3_00);

    const health = await readHealth(t.ctx);

    expect(firedIn(health)).toEqual(expect.arrayContaining(['FH-002', 'FH-012']));
    expect(indicatorOf(health, 'profitRate').assessment).toBe('toWatch');
  });
});

describe('FH-004, Significant Income reduction', () => {
  it.each([
    ['one centime less than 15%', 850_001, false],
    ['15%', 850_000, true],
    ['one centime more than 15%', 849_999, true],
  ])('with a fall of %s', async (_, now, isFired) => {
    await seed([
      [BEFORE, 'salary', 1_000_000],
      [NOW, 'salary', now],
    ]);

    expect(firedIn(await readHealth(t.ctx)).includes('FH-004')).toBe(isFired);
  });

  it('stands on its own in Income stability when the Profit rate holds', async () => {
    await seed([
      [BEFORE, 'salary', 1_000_000],
      [BEFORE, 'groceries', -500_000],
      [NOW, 'salary', 800_000],
      [NOW, 'groceries', -400_000],
    ]);

    const health = await readHealth(t.ctx);
    const insight = insightOf(health, 'FH-004');

    expect(rulesOf(health)[0]).toBe('FH-004');
    expect(insight).toMatchObject({ dimension: 'incomeStability', chfAtStake: 200_000 });
    expect(textWords(insight.message, fmt)).toBe(
      "Income fell by 20.0%, from CHF 10'000 to CHF 8'000 (vs 22 Nov 2024 – 19 Feb).",
    );
  });
});

describe('FH-005, Significant Expense increase', () => {
  it.each([
    ['one centime less than 15%', 1_149_999, false],
    ['15%', 1_150_000, true],
    ['one centime more than 15%', 1_150_001, true],
  ])('with a rise of %s', async (_, now, isFired) => {
    await seed([
      [BEFORE, 'groceries', -1_000_000],
      [NOW, 'groceries', -now],
    ]);

    expect(firedIn(await readHealth(t.ctx)).includes('FH-005')).toBe(isFired);
  });

  it('stands on its own in Spending structure when Income rises as much', async () => {
    await seed([
      [BEFORE, 'salary', 1_000_000],
      [BEFORE, 'groceries', -500_000],
      [NOW, 'salary', 1_200_000],
      [NOW, 'groceries', -600_000],
    ]);

    const health = await readHealth(t.ctx);
    const insight = insightOf(health, 'FH-005');

    expect(rulesOf(health)[0]).toBe('FH-005');
    expect(insight).toMatchObject({ dimension: 'spendingStructure', chfAtStake: 100_000 });
    expect(textWords(insight.message, fmt)).toBe(
      "Expense rose by 20.0%, from CHF 5'000 to CHF 6'000 (vs 22 Nov 2024 – 19 Feb).",
    );
  });
});

describe('FH-007, Income Category concentration', () => {
  it.each([
    ['one centime under 80%', 799_999, false],
    ['80%', 800_000, false],
    ['one centime over 80%', 800_001, true],
  ])('with a largest Category at %s', async (_, salary, isFired) => {
    await seed([SINCE_BEFORE, [NOW, 'salary', salary], [NOW, 'rent', 1_000_000 - salary]]);

    expect(firedIn(await readHealth(t.ctx)).includes('FH-007')).toBe(isFired);
  });

  it('names the Category, and is neutral', async () => {
    await seed([SINCE_BEFORE, [NOW, 'salary', 900_000], [NOW, 'rent', 100_000]]);

    const health = await readHealth(t.ctx);
    const insight = insightOf(health, 'FH-007');

    expect(insight).toMatchObject({ dimension: 'incomeStability', assessment: 'neutral' });
    expect(textWords(insight.message, fmt)).toBe(
      "Largest Income Category: Pay › Salary. It brought in 90.0% of Income over the Period: CHF 9'000 of CHF 10'000.",
    );
    expect(indicatorOf(health, 'largestIncomeCategoryShare').assessment).toBe('neutral');
  });
});

/** Last 12 months, with a Profit of 100.00 in each of `profitable` and a loss in `losing`. */
const seedMonths = (profitable: readonly string[], losing: readonly string[]) =>
  seed([
    ...profitable.map((month): Row => [`${month}-01`, 'salary', 10_000]),
    ...losing.map((month): Row => [`${month}-01`, 'groceries', -10_000]),
  ]);

describe('FH-008, Irregular monthly Profit', () => {
  it.each([
    ['half', ['2025-01', '2025-02'], ['2025-03', '2025-04'], false],
    ['under half', ['2024-12', '2025-01'], ['2025-02', '2025-03', '2025-04'], true],
    ['over half', ['2024-12', '2025-01', '2025-02'], ['2025-03', '2025-04'], false],
  ])('with %s of the complete months profitable', async (_, profitable, losing, isFired) => {
    await seedMonths(profitable, losing);

    const health = await readHealth(t.ctx, 'rolling-12-months');

    expect(firedIn(health).includes('FH-008')).toBe(isFired);
  });

  it('counts the months', async () => {
    await seedMonths(['2025-02'], ['2025-03', '2025-04']);

    const insight = insightOf(await readHealth(t.ctx, 'rolling-12-months'), 'FH-008');

    expect(insight).toMatchObject({ indicatorIds: ['profitableMonths'], chfAtStake: 10_000 });
    expect(textWords(insight.message, fmt)).toBe(
      'Profit was above zero in 1 of the 3 complete months, or 33.3%.',
    );
  });

  it('needs 3 complete months', async () => {
    await seedMonths([], ['2025-03', '2025-04']);

    const health = await readHealth(t.ctx, 'rolling-12-months');

    expect(firedIn(health)).not.toContain('FH-008');
    expect(reasonOf(health, 'FH-008')).toBe(
      'It needs at least 3 complete months in the Period: there are 2.',
    );
  });
});

describe('what each rule needs', () => {
  const DEFICIT: readonly Row[] = [
    ['2024-06-01', 'salary', 100_000],
    [NOW, 'salary', 100_000],
    [NOW, 'groceries', -200_000],
  ];
  const readFrom = async (from: string) =>
    (await loadFinancialHealth(t.ctx, { kind: 'custom', from })).health!;

  it('is a Period of 90 days for all but FH-008', async () => {
    await seed(DEFICIT);

    const [of90, of89] = [await readFrom('2025-02-20'), await readFrom('2025-02-21')];

    expect(firedIn(of90)).toContain('FH-001');
    expect(firedIn(of89)).toEqual([]);
    expect(of89.notChecked.map(({ rule }) => rule)).toEqual([
      'FH-001',
      'FH-002',
      'FH-003',
      'FH-004',
      'FH-005',
      'FH-007',
      'FH-008',
      'FH-012',
    ]);
    expect(reasonOf(of89, 'FH-001')).toBe(
      'It needs a Period of at least 90 days: this one has 89.',
    );
    expect(reasonOf(of89, 'FH-008')).toContain('at least 3 complete months');
    expect(indicatorOf(of89, 'profit').assessment).toBe('neutral');
  });

  it('is a covered Comparison period for a change', async () => {
    await seed([
      ['2025-02-10', 'salary', 100_000],
      [NOW, 'salary', 50_000],
      [NOW, 'groceries', -60_000],
    ]);

    const health = await readHealth(t.ctx);

    expect(rulesOf(health)).toEqual(['FH-001', 'FH-007']);
    for (const rule of ['FH-003', 'FH-004', 'FH-005', 'FH-012'])
      expect(reasonOf(health, rule)).toMatch(/^Not compared: .*\.$/);
  });

  it('is an available indicator: without one the rule says why it was not checked', async () => {
    await seed([SINCE_BEFORE, [NOW, 'groceries', -60_000]]);

    const health = await readHealth(t.ctx);

    expect(rulesOf(health)).toEqual(['FH-001']);
    expect(reasonOf(health, 'FH-002')).toBe('Income is zero over this Period.');
    expect(reasonOf(health, 'FH-007')).toBe('Income is zero over this Period.');
    expect(reasonOf(health, 'FH-001')).toBeUndefined();
  });

  it('finds nothing to report when every rule is silent', async () => {
    await seed([
      [BEFORE, 'salary', 50_000],
      [BEFORE, 'rent', 50_000],
      [BEFORE, 'groceries', -50_000],
      [NOW, 'salary', 50_000],
      [NOW, 'rent', 50_000],
      [NOW, 'groceries', -50_000],
    ]);

    const health = await readHealth(t.ctx);

    expect(health.insights).toEqual([]);
    expect(health.notChecked.map(({ rule }) => rule)).toEqual(['FH-008']);
  });
});

describe('Partial data', () => {
  it('qualifies the insights that read it', async () => {
    await seed([SINCE_BEFORE, [NOW, null, -5_000], [NOW, 'groceries', -60_000]]);

    const insight = insightOf(await readHealth(t.ctx), 'FH-001');

    expect(insight.confidence.level).toBe('partial');
    expect(insight.confidence.reasons[0]!.text).toContain('Unclassified');
  });

  it('counts the Comparison period’s for a change in the Profit rate, not for the rate', async () => {
    await seed([
      [BEFORE, null, -500_000],
      [BEFORE, 'salary', 1_000_000],
      [BEFORE, 'groceries', -500_000],
      [NOW, 'salary', 1_000_000],
      [NOW, 'groceries', -980_000],
    ]);

    const health = await readHealth(t.ctx);

    expect(insightOf(health, 'FH-003').confidence.level).toBe('partial');
    expect(insightOf(health, 'FH-002').confidence.level).toBe('complete');
  });
});

describe('a cause is told inside its result', () => {
  it('puts the falling rate, Income and Expense inside an operating deficit', async () => {
    await seed([
      [BEFORE, 'salary', 1_000_000],
      [BEFORE, 'groceries', -500_000],
      [NOW, 'salary', 800_000],
      [NOW, 'groceries', -900_000],
    ]);

    const health = await readHealth(t.ctx);

    // The rate fell by 62.5 points of CHF 8'000, Expense rose by CHF 4'000 and Income fell by 2'000.
    expect(rulesOf(health)).toEqual(['FH-001 (FH-003, FH-005, FH-004)', 'FH-007']);
    for (const id of ['profit', 'profitRate', 'incomeGrowth', 'expenseGrowth'])
      expect(indicatorOf(health, id).assessment).toBe('toWatch');
  });

  it('puts Income and Expense inside a falling Profit rate without a deficit', async () => {
    await seed([
      [BEFORE, 'salary', 1_000_000],
      [BEFORE, 'groceries', -500_000],
      [NOW, 'salary', 800_000],
      [NOW, 'groceries', -600_000],
    ]);

    expect(rulesOf(await readHealth(t.ctx))).toEqual(['FH-003 (FH-004, FH-005)', 'FH-007']);
  });

  it('keeps an operating deficit and irregular months apart', async () => {
    await seedMonths(['2025-02'], ['2025-03', '2025-04', '2025-05']);

    const rules = rulesOf(await readHealth(t.ctx, 'rolling-12-months'));

    expect(rules).toEqual(['FH-001', 'FH-008', 'FH-007']);
  });
});

describe('the order', () => {
  it('is to watch, then neutral, then positive', async () => {
    await seedRates(1_00, 3_00);

    expect(rulesOf(await readHealth(t.ctx))).toEqual(['FH-002', 'FH-007', 'FH-012']);
  });

  it('is the severity before the CHF at stake', async () => {
    // Income falls by CHF 2'000; the Profit left, over both stretches, is CHF 100.
    await seed([
      [BEFORE, 'salary', 1_000_000],
      [BEFORE, 'groceries', -980_000],
      [NOW, 'salary', 800_000],
      [NOW, 'groceries', -790_000],
    ]);

    expect(rulesOf(await readHealth(t.ctx))).toEqual(['FH-004', 'FH-002', 'FH-007']);
  });

  /** All of Income in one month of four, so FH-002 and FH-008, of one severity, both fire. */
  const seedIrregular = (may: readonly Row[]) =>
    seed([
      ['2025-01-01', 'salary', 1_000_000],
      ['2025-02-01', 'groceries', -320_000],
      ['2025-03-01', 'groceries', -320_000],
      ['2025-04-01', 'groceries', -320_000],
      ...may,
    ]);

  it('is the largest CHF at stake first, for one severity', async () => {
    // Over the complete months Profit is CHF 400; over the Period, with May, CHF 300 then 450.
    await seedIrregular([['2025-05-02', 'groceries', -10_000]]);
    expect(rulesOf(await readHealth(t.ctx, 'rolling-12-months')).slice(0, 2)).toEqual([
      'FH-008',
      'FH-002',
    ]);

    await seed([['2025-05-03', 'salary', 15_000]]);
    expect(rulesOf(await readHealth(t.ctx, 'rolling-12-months')).slice(0, 2)).toEqual([
      'FH-002',
      'FH-008',
    ]);
  });

  it('is the rule number when nothing else tells them apart', async () => {
    await seedIrregular([]);

    expect(rulesOf(await readHealth(t.ctx, 'rolling-12-months')).slice(0, 2)).toEqual([
      'FH-002',
      'FH-008',
    ]);
  });

  it('is Complete before Partial, whatever the CHF at stake', async () => {
    // May's Unclassified money makes the Period's Profit rate Partial, not the complete months'.
    await seedIrregular([
      ['2025-05-03', 'salary', 5_000],
      ['2025-05-04', null, -200_000],
    ]);

    const health = await readHealth(t.ctx, 'rolling-12-months');

    expect(insightOf(health, 'FH-002')).toMatchObject({
      chfAtStake: 45_000,
      confidence: { level: 'partial' },
    });
    expect(insightOf(health, 'FH-008').chfAtStake).toBe(40_000);
    expect(rulesOf(health).slice(0, 2)).toEqual(['FH-008', 'FH-002']);
  });
});
