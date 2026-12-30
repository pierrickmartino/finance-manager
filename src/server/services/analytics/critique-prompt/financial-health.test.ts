import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixToday, seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { indicatorOf, readHealth, SINCE_20_FEBRUARY } from '@test/support/financial-health';
import { NOW, setupInsightHousehold, SINCE_BEFORE } from '@test/support/insights';
import { seedOwingMortgage } from '@test/support/mortgages';
import { seedLifePolicy, seedPensionAsset } from '@test/support/pension';
import { openTestAccount, seedStatement } from '@test/support/tax';
import type { DataConfidence, FinancialHealth } from '@/lib/financial-health/indicator';
import { createCategory, createCategoryGroup } from '../../categories';
import { recordBalanceSnapshot } from '../../balance-snapshots';
import { createRealEstate, recordValuation } from '../../real-estate';
import { buildCritiquePrompt } from '.';

/** The Critique prompt's Financial health section (GLOSSARY, ADR-0040, ADR-0062). */

const t = setupTestDatabase();

const HEADING = '## Financial health\n';

/** The section alone, read over 20 February to 20 May 2025 unless told otherwise. */
async function healthSection(...pins: [Parameters<typeof buildCritiquePrompt>[2]?]) {
  const text = await buildCritiquePrompt(t.ctx, SINCE_20_FEBRUARY, ...pins);
  const start = text.indexOf(HEADING);
  if (start < 0) throw new Error(`No Financial health section in:\n${text}`);
  const next = text.indexOf('\n## ', start + 1);
  return text.slice(start, next < 0 ? undefined : next).trim();
}

/** The line of one indicator, insight or rule, by what it starts with. */
function lineOf(section: string, start: string): string {
  const line = section.split('\n').find((one) => one.trimStart().startsWith(start));
  if (line === undefined) throw new Error(`No line starting "${start}" in:\n${section}`);
  return line.trimStart();
}

/** The Data confidence references the section lists, by number: "DC-1" to its sentence. */
const referencesOf = (section: string): Map<string, string> =>
  new Map(
    [...section.matchAll(/^- (DC-\d+): (.+)$/gm)].map(([, number, text]) => [number!, text!]),
  );

/** The sentences a text cites, in its order. */
const citedBy = (text: string, section: string): (string | undefined)[] =>
  [...text.matchAll(/DC-\d+/g)].map(([number]) => referencesOf(section).get(number));

describe('of an everyday household', () => {
  const { seed, seedHome } = setupInsightHousehold(t);

  it('states its Period, that it ignores Card Periods, and the version of the thresholds', async () => {
    await seed([SINCE_BEFORE, [NOW, 'salary', 1_000_00]]);

    const section = await healthSection({ 'profit-and-loss': 'year-to-date' });

    expect(section).toContain('Period: 20 Feb – 20 May 2025 (today).');
    expect(section).toContain('ignores Card Periods');
    expect(section).toContain('thresholds (version 1)');
    expect(section).toBe(await healthSection());
  });

  it('gives an indicator its dates, change and Data confidence', async () => {
    await seed([
      ['2024-01-01', null, -1],
      ['2024-12-10', 'salary', 1_000_00],
      ['2024-12-11', 'groceries', -200_00],
      [NOW, 'salary', 2_000_00],
      [NOW, 'groceries', -500_00],
    ]);

    const section = await healthSection();

    expect(section).toContain('\n### Profitability\n');
    expect(lineOf(section, '- Profit:')).toMatch(
      /^- Profit: CHF 1'500, over the Period \(20 Feb 2025 – 20 May 2025\); change CHF \+700 \(\+87\.5%\) vs .*22 Nov.*19 Feb.*, from CHF 800\. Data confidence: Complete\./,
    );
    expect(lineOf(section, '- Profit rate:')).toMatch(
      /^- Profit rate: 75\.0%, .*change -5\.0 percentage points vs .*, from 80\.0%\./,
    );
    expect(lineOf(section, '- Liquid assets:')).toMatch(
      /^- Liquid assets: CHF 2'300, on 20 May 2025\./,
    );
  });

  it('says a figure is Unavailable and why, never zero', async () => {
    await seed([SINCE_BEFORE, [NOW, 'groceries', -500_00]]);

    const section = await healthSection();

    expect(lineOf(section, '- Profit rate:')).toMatch(
      /^- Profit rate: Unavailable, over the Period .*Data confidence: Unavailable\. Income is zero over this Period\./,
    );
  });

  it('says why an indicator is not compared', async () => {
    await seed([
      ['2025-02-01', 'salary', 100_00],
      [NOW, 'salary', 1_000_00],
    ]);

    const line = lineOf(await healthSection(), '- Profit:');

    expect(line).toMatch(/\. Not compared: /);
    expect(line).not.toContain('change ');
  });

  it('gives the insights in order, a cause inside its result, then the rules not checked', async () => {
    await seed([
      ['2024-01-01', null, -1],
      ['2024-12-10', 'salary', 1_000_00],
      ['2024-12-11', 'groceries', -900_00],
      [NOW, 'salary', 1_000_00],
      [NOW, 'groceries', -1_500_00],
    ]);
    const health = await readHealth(t.ctx);

    const section = await healthSection();

    expect(lineOf(section, '1. ')).toMatch(
      /^1\. Operating deficit \(FH-001\), to watch\. Expense was CHF 1'500 and Income CHF 1'000, which leaves a Profit of CHF -500 over the Period\. Condition: Profit is negative\. Data confidence: Complete\./,
    );
    expect(section).toMatch(
      /\n {3}- Part of it: Significant Expense increase \(FH-005\), to watch\. Expense rose by 66\.7%/,
    );
    const printed = [...section.matchAll(/^\d+\. .*\((FH-\d+)\)/gm)].map(([, rule]) => rule);
    expect(printed).toEqual(health.insights.map(({ rule }) => rule));
    const unchecked = [...section.matchAll(/^- .*\((FH-\d+)\): .+\.$/gm)].map(([, rule]) => rule);
    expect(unchecked.length).toBeGreaterThan(0);
    expect(unchecked).toEqual(health.notChecked.map(({ rule }) => rule));
  });

  it('says so when no rule found anything', async () => {
    await seed([['2025-05-01', 'salary', 1_000_00]]);

    const section = await healthSection();

    expect(section).toContain('No rule found anything to report over this Period.');
    expect(section).toContain('### Rules not checked');
  });

  it('says there is no Mortgage rather than leaving the figures out in silence', async () => {
    await seed([[NOW, 'salary', 1_000_00]]);
    expect(await healthSection()).toContain('No Mortgage is recorded');

    await seedHome();
    expect(await healthSection()).not.toContain('No Mortgage is recorded');
  });

  it('holds every indicator of the service, by dimension, with its own value', async () => {
    await seed([
      ['2024-01-01', null, -1],
      ['2024-12-10', 'salary', 9_000_00],
      ['2024-12-11', 'groceries', -4_000_00],
      [NOW, 'salary', 12_000_00],
      [NOW, 'groceries', -5_000_00],
      [NOW, 'gift', -1_000_00],
    ]);
    await seedHome();
    const health = await readHealth(t.ctx);

    const section = await healthSection();

    const parts = section.split('\n### ').slice(1);
    for (const { label, indicators } of health.dimensions) {
      const part = parts.find((one) => one.startsWith(`${label}\n`)) ?? '';
      const lines = part.split('\n').filter((line) => line.startsWith('- '));
      expect(lines, label).toHaveLength(indicators.length);
      indicators.forEach((indicator, index) => {
        expect(lines[index]).toContain(`- ${indicator.label}: ${stated(indicator.value)}, `);
      });
    }
    expect(lineOf(section, '- Next Maturity date:')).toContain(': 1 Jan 2033, ');
  });
});

/** A value rounded as the page rounds it, written out here apart from the code under test. */
function stated(value: FinancialHealth['dimensions'][number]['indicators'][number]['value']) {
  if (value === null) return 'Unavailable';
  if (value.unit === 'date') return '1 Jan 2033';
  const { unit, amount } = value;
  const grouped = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  const sign = amount < 0 ? '-' : '';
  const size = Math.abs(amount);
  if (unit === 'chf') return `CHF ${sign}${grouped((size / 100).toFixed(0))}`;
  if (unit === 'percent') return `${sign}${(size * 100).toFixed(1)}%`;
  if (unit === 'percentagePoints') return `${sign}${(size * 100).toFixed(1)} percentage points`;
  if (unit === 'months') return `${sign}${size.toFixed(1)} months`;
  return unit === 'ratio' ? amount.toFixed(2) : String(amount);
}

it('says there is nothing to read with no Transactions', async () => {
  expect(await healthSection()).toContain('There are no Transactions yet');
});

describe('of a household whose data is in doubt', () => {
  beforeEach(() => fixToday('2025-05-20'));
  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * Every name starts with "Qwv". Each kind of Data confidence reason that names something stands
   * on the page: an Account never imported, Stale, with a Gap, with Gaps, or not matching its
   * Statement; a Mortgage naming no Real Estate; a Real Estate with no Valuation; an old Valuation,
   * Life policy value and Pension asset value.
   */
  async function seedDoubts(): Promise<void> {
    const daily = await seedAccount(t.ctx, 'Qwv Daily');
    const joint = await seedAccount(t.ctx, 'Qwv Joint');
    const spare = await seedAccount(t.ctx, 'Qwv Spare');
    await seedAccount(t.ctx, 'Qwv New');
    const { id: groupId } = await createCategoryGroup(t.ctx, { name: 'Pay', type: 'income' });
    const { id: categoryId } = await createCategory(t.ctx, { groupId, name: 'Salary' });
    const named = {
      rawDescription: 'QWV STANDING ORDER 0042',
      counterpartyName: 'Qwv Counterparty',
      classify: { categoryId, payeeName: 'Qwv Employer' },
    };
    await seedClassified(t.ctx, daily, [
      { bookingDate: '2024-01-01', amountMinor: 1_000_00, ...named },
      { bookingDate: NOW, amountMinor: 5_000_00, ...named },
      { bookingDate: NOW, amountMinor: -700_00, rawDescription: 'QWV CARD PAYMENT' },
    ]);
    const db = t.ctx.db;
    await seedStatement(db, joint.id, { from: '2025-01-01', to: '2025-02-28' });
    await seedStatement(db, joint.id, { from: '2025-03-10', to: '2025-05-19' });
    await seedClassified(t.ctx, joint, [{ bookingDate: '2025-04-01', amountMinor: 1, ...named }]);
    await recordBalanceSnapshot(t.ctx, {
      accountId: joint.id,
      date: '2025-04-30',
      balanceMinor: 123,
    });
    await seedStatement(db, spare.id, { from: '2025-01-01', to: '2025-02-28' });
    await seedStatement(db, spare.id, { from: '2025-03-05', to: '2025-03-10' });
    await seedStatement(db, spare.id, { from: '2025-03-20', to: '2025-03-31' });
    const { id: chalet } = await createRealEstate(t.ctx, { name: 'Qwv Chalet' });
    await recordValuation(t.ctx, chalet, { date: '2022-01-01', amountMinor: 900_000_00 });
    const { id: flat } = await createRealEstate(t.ctx, { name: 'Qwv Flat' });
    const owed = { owedMinor: 100_000_00 };
    await seedOwingMortgage(t.ctx, { ...owed, name: 'Qwv First', realEstateId: chalet });
    await seedOwingMortgage(t.ctx, { ...owed, name: 'Qwv Second', realEstateId: flat });
    await seedOwingMortgage(t.ctx, { ...owed, name: 'Qwv Third', realEstateId: null });
    await seedLifePolicy(t.ctx, 'Qwv Policy', false, [['2022-12-31', 15_000_00]]);
    await seedPensionAsset(t.ctx, 'Qwv Fund', [['2022-12-31', 300_000_00]]);
  }

  const REASONS = {
    'Qwv New has no Import yet.': 'An Account has no Import yet.',
    'Qwv Spare is Stale: its data ends 31 Mar 2025.':
      'An Account is Stale: its data ends 31 Mar 2025.',
    'Qwv Spare has 2 Gaps: some days no Import covers.':
      'An Account has 2 Gaps: some days no Import covers.',
    'Qwv Joint has a Gap: no Import covers 1 Mar – 9 Mar 2025.':
      'An Account has a Gap: no Import covers 1 Mar – 9 Mar 2025.',
    'Qwv Joint does not match its Statement balance of 30 Apr 2025.':
      'An Account does not match its Statement balance of 30 Apr 2025.',
    'Qwv Third names no Real Estate and is not counted.':
      'A Mortgage names no Real Estate and is not counted.',
    'Qwv Flat has no Valuation and counts for nothing.':
      'A Real Estate has no Valuation and counts for nothing.',
    'Qwv Chalet was last valued 1 Jan 2022, more than 15 months ago.':
      'A Real Estate was last valued 1 Jan 2022, more than 15 months ago.',
    'Qwv Policy was last valued 31 Dec 2022, more than 15 months ago.':
      'A Life policy was last valued 31 Dec 2022, more than 15 months ago.',
    'Qwv Fund was last valued 31 Dec 2022, more than 15 months ago.':
      'A Pension asset was last valued 31 Dec 2022, more than 15 months ago.',
    'The Rate stress test withholds it: no Mortgage interest was booked in the last 12 months for Qwv First, Qwv Second, Qwv Third.':
      'The Rate stress test withholds it: no Mortgage interest was booked in the last 12 months for 3 Mortgages.',
  };

  const reasonsOf = ({ dimensions, notChecked }: FinancialHealth): string[] => [
    ...dimensions
      .flatMap(({ indicators }) => indicators)
      .flatMap(({ confidence, change }) => [
        ...confidence.reasons,
        ...(change?.confidence.reasons ?? []),
      ])
      .map(({ text }) => text),
    ...notChecked.map(({ reason }) => reason.text),
  ];

  it('gives every reason of the page without the name in it', async () => {
    await seedDoubts();
    const onPage = reasonsOf(await readHealth(t.ctx));

    const section = await healthSection();

    // The names are on the page, so the section would hold them if it took its words as they are.
    expect(onPage).toEqual(expect.arrayContaining(Object.keys(REASONS)));
    for (const unnamed of Object.values(REASONS)) expect(section).toContain(unnamed);
    expect(section).not.toMatch(/qwv|0042/i);
  });

  it('names no Account without an FX rate, nor its currency', async () => {
    await seedDoubts();
    await openTestAccount(t.ctx, 'Qwv Dollars', {
      currency: 'USD',
      openingBalanceMinor: 50_00,
      openingDate: '2023-01-01',
    });
    const { confidence } = indicatorOf(await readHealth(t.ctx), 'netWorth');

    const section = await healthSection();

    const reason = 'has no FX rate and is not counted.';
    expect(confidence.reasons.map(({ text }) => text)).toContain(`Qwv Dollars ${reason}`);
    expect(section).toContain(`An Account ${reason}`);
    expect(section).not.toMatch(/qwv|USD/i);
  });

  it('gives what casts doubt on a change alone, naming nothing', async () => {
    await seedDoubts();
    const { id } = await seedAccount(t.ctx, 'Qwv Past');
    await seedStatement(t.ctx.db, id, { from: '2024-11-01', to: '2024-12-10' });
    await seedStatement(t.ctx.db, id, { from: '2024-12-20', to: '2025-05-19' });
    const { confidence, change } = indicatorOf(await readHealth(t.ctx), 'profit');
    const gap = 'has a Gap: no Import covers 11 Dec – 19 Dec 2024.';

    const section = await healthSection();

    const textsOf = ({ reasons }: DataConfidence) => reasons.map(({ text }) => text);
    expect(textsOf(confidence)).not.toContain(`Qwv Past ${gap}`);
    expect(textsOf(change!.confidence)).toContain(`Qwv Past ${gap}`);
    for (const start of ['- Profit:', '- Net cash flow:']) {
      const [own, ofChange] = lineOf(section, start).split('Data confidence of the change: ');
      expect(citedBy(own!, section)).not.toContain(`An Account ${gap}`);
      expect(citedBy(ofChange!, section)).toContain(`An Account ${gap}`);
    }
    expect(section).not.toMatch(/qwv|0042/i);
  });

  it('tells a reason given in several places once, and cites it by its number', async () => {
    await seedDoubts();

    const section = await healthSection();

    const references = referencesOf(section);
    const [list, rest] = section.split('\n### Financial insights');
    expect([...references.values()]).toContain('An Account is Stale: its data ends 31 Mar 2025.');
    expect([...references.keys()]).toEqual([...references].map((_, index) => `DC-${index + 1}`));
    for (const number of references.keys()) {
      const citations = rest!.match(new RegExp(`${number}\\b`, 'g')) ?? [];
      expect(citations.length, number).toBeGreaterThan(1);
    }
    for (const text of references.values()) expect(section.split(text), text).toHaveLength(2);
    expect(citedBy(rest!, section)).not.toContain(undefined);
    expect(list).toContain('### Data confidence references');
  });

  it("leaves a figure's own reason and Unclassified money on its line, never as a reference", async () => {
    await seedDoubts();

    const references = [...referencesOf(await healthSection()).values()];

    expect(references.length).toBeGreaterThan(0);
    for (const text of references)
      expect(text).toMatch(/^(An? [A-Z]|The FX rates|\d+ Transactions?)/);
  });

  it("tells reasons alike once, and gives the largest Account's share without its name", async () => {
    await seedDoubts();
    await seedAccount(t.ctx, 'Qwv Other');

    const section = await healthSection();
    const line = lineOf(section, '- Largest Account concentration:');

    expect(line).toMatch(/^- Largest Account concentration: \d+\.\d%, on 20 May 2025\./);
    const [, twice] = /(DC-\d+) ×2/.exec(line) ?? [];
    expect(referencesOf(section).get(twice!)).toBe('An Account has no Import yet.');
    expect(line.split(`${twice} `)).toHaveLength(2);
  });
});

describe('of a household with Mortgage interest to watch', () => {
  const { seed, seedHome, seedInterest } = setupInsightHousehold(t);

  it('gives the figures of a rise in rates as totals, naming no Mortgage or Real Estate', async () => {
    const tranche = await seedHome();
    await seed([
      ['2023-05-21', null, -1],
      [NOW, 'salary', 15_000_00],
    ]);
    await seedInterest(tranche);

    const section = await healthSection();

    expect(section).toContain(
      "One more percentage point on every Mortgage would cost CHF 8'000 a year, against a Profit of CHF 3'000 over the last 12 months. CHF 300'000 of the Outstanding balance, or 37.5%, is in SARON Tranches today.",
    );
    expect(section).not.toMatch(/Chalet|\bHome\b|SARON loan|\bUBS\b/);
  });
});
