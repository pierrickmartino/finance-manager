import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, seedClassified, seedEarlyStart } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { seedLifePolicy, seedPensionAsset } from '@test/support/pension';
import { MONTHLY } from '@test/support/periods';
import { presetPeriod } from '@/lib/analytics/period';
import { createAccount, type Account } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { createRealEstate, recordValuation } from '../real-estate';
import { buildCritiquePrompt } from './critique-prompt';
import { changeInWords, chf } from './critique-prompt/format';

/** The Critique prompt (GLOSSARY, ADR-0040). */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

/** An Account at a Bank whose name appears nowhere else, so its absence can be checked. */
async function everyday(): Promise<Account> {
  const bank = await createBank(t.ctx, { name: 'Zyx Bank' });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name: 'Everyday',
    currency: 'CHF',
    iban: 'CH93 0076 2011 6238 5295 7',
    kind: 'current',
    importFormat: 'ubs_csv',
    openingBalanceMinor: 0,
  });
}

/**
 * Today is 20 May 2025; the data starts in 2020. A salary of 1,000.00 and groceries of 200.40 in
 * spring 2024 (the Comparison period of the last 12 months), then a salary of 1,200.00 in June
 * 2024, groceries of 300.60 in March 2025 and a bonus of 500.50 in May 2025 (the Period).
 */
async function household(): Promise<Account> {
  const pay = await createCategoryGroup(t.ctx, { name: 'Income', type: 'income' });
  const living = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  const salary = await createCategory(t.ctx, { groupId: pay.id, name: 'Salary' });
  const groceries = await createCategory(t.ctx, { groupId: living.id, name: 'Groceries' });
  const account = await everyday();
  await seedEarlyStart(t.ctx, account);
  const earn = { categoryId: salary.id, payeeName: 'Zyx Employer' };
  const shop = { categoryId: groceries.id, payeeName: 'Zyx Grocer' };
  await seedClassified(t.ctx, account, [
    { bookingDate: '2024-03-10', amountMinor: 100_000, classify: earn },
    { bookingDate: '2024-04-15', amountMinor: -20_040, classify: shop },
    { bookingDate: '2024-06-10', amountMinor: 120_000, classify: earn },
    {
      bookingDate: '2025-03-05',
      amountMinor: -30_060,
      rawDescription: 'ZYX CARD PAYMENT 0042',
      counterpartyName: 'Zyx Counterparty',
      classify: shop,
    },
    { bookingDate: '2025-05-05', amountMinor: 50_050, classify: earn },
  ]);
  return account;
}

/**
 * The household, plus a EUR savings Account at a Bank named nowhere else, holding EUR 1,000.00
 * since 2020 with no Transactions. CHF per EUR: 0.90 from 1 May 2023, 0.92 from 1 December 2023,
 * 0.95 from 1 May 2024, 0.96 from 1 December 2024 and 0.97 from 1 May 2025.
 */
async function householdWithEuros(): Promise<void> {
  await household();
  const bank = await createBank(t.ctx, { name: 'Qwv Bank' });
  await createAccount(t.ctx, {
    bankId: bank.id,
    name: 'Qwv Savings',
    currency: 'EUR',
    iban: 'FR76 3000 6000 0112 3456 7890 189',
    kind: 'savings',
    importFormat: null,
    openingDate: '2020-01-01',
    openingBalanceMinor: 100_000,
  });
  await seedEurRates(t.ctx, [
    ['2023-05-01', '0.9000'],
    ['2023-12-01', '0.9200'],
    ['2024-05-01', '0.9500'],
    ['2024-12-01', '0.9600'],
    ['2025-05-01', '0.9700'],
  ]);
}

/** The prompt's `##` headings, in order. */
const headings = (text: string) => [...text.matchAll(/^## (.+)$/gm)].map((match) => match[1]);

/** One `##` section's text, its heading included, up to the next one or the end. */
function section(text: string, heading: string): string {
  const start = text.indexOf(`## ${heading}\n`);
  if (start < 0) throw new Error(`No "${heading}" section in:\n${text}`);
  const next = text.indexOf('\n## ', start + 1);
  return text.slice(start, next < 0 ? undefined : next).trim();
}

/**
 * The prompt without the EUR FX rate section, the one place that names a currency other than CHF,
 * to check no Account's currency shows elsewhere.
 */
const withoutEurFxRate = (text: string) => text.replace(section(text, 'EUR FX rate'), '');

/** The prompt without its Financial health, whose sentences on its limits name kinds of holding. */
const withoutFinancialHealth = (text: string) =>
  text.replace(section(text, 'Financial health'), '');

describe('Critique prompt', () => {
  it('opens with the fixed preamble, then the sections in page order', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    const preamble = text.slice(0, text.indexOf('\n## '));
    expect(preamble).toMatch(/^Please critique the finances of a Swiss household/);
    expect(preamble).toContain('Swiss francs (CHF), rounded to whole francs');
    expect(preamble).toContain('income, spending, savings and trends');
    expect(preamble).toContain('data gap');
    expect(headings(text)).toEqual([
      'Key figures',
      'Profit and loss',
      'Spending insights',
      'Account balances in CHF',
      'Income by Category',
      'Spending by Category',
      'Capital movements',
      'Profit per interval',
      'EUR FX rate',
      'Financial health',
    ]);
  });

  it('states the Profit and loss over the Period against the Comparison period, Expense positive', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // Income 1,700.50 and Expense 300.60 over the Period, against 1,000.00 and 200.40 over the
    // Comparison period: +70.1% and +50.0%. Profit 1,399.90 against 799.60, +75.1%.
    expect(section(text, 'Profit and loss')).toBe(
      [
        '## Profit and loss',
        '',
        'Period: Last 12 months, 21 May 2024 – 20 May 2025 (today).',
        'Comparison period: 22 May 2023 – 20 May 2024.',
        'Expense is shown as a positive amount: what went out, net of refunds.',
        '',
        '| | Over the Period | Over the Comparison period | Change |',
        '| --- | ---: | ---: | ---: |',
        "| Income | CHF 1'701 | CHF 1'000 | CHF +701 (+70.1%) |",
        '| Expense | CHF 301 | CHF 200 | CHF +100 (+50.0%) |',
        "| Profit | CHF 1'400 | CHF 800 | CHF +600 (+75.1%) |",
        "| Net cash flow | CHF 1'400 | CHF 800 | CHF +600 (+75.1%) |",
        // Every Account is in CHF and opened empty: Net worth moved by the Net cash flow.
        "| Change in Net worth | CHF 1'400 | CHF 800 | CHF +600 (+75.1%) |",
      ].join('\n'),
    );
  });

  it('reads and labels a pinned Profit and loss over its Card Period', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY, { 'profit-and-loss': 'year-to-date' });

    const profitAndLoss = section(text, 'Profit and loss');
    expect(profitAndLoss).toContain(
      "Card Period: Year to date, 1 Jan – 20 May 2025 (today). This section is pinned to it; the others follow the page's Period.",
    );
    expect(profitAndLoss).not.toContain('Last 12 months');
    expect(profitAndLoss).toContain("| Income | CHF 501 | CHF 1'000 |");
    expect(profitAndLoss).toContain('| Profit | CHF 200 | CHF 800 |');
    // The other sections still follow the page.
    expect(section(text, 'Key figures')).toContain('Period: Last 12 months');
  });

  it('carries the FX effect and the change in Net worth for a household with a EUR Account', async () => {
    fixToday('2025-05-20');
    await householdWithEuros();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // EUR 1,000.00 went from 0.95 to 0.97 over the Period (+20.00), and from 0.90 to 0.95 over
    // the Comparison period (+50.00). Net worth moved by the Net cash flow and the FX effect:
    // 1,399.90 + 20.00 against 799.60 + 50.00. Nothing else moved it.
    const profitAndLoss = section(text, 'Profit and loss');
    expect(profitAndLoss).toContain(
      [
        "| Net cash flow | CHF 1'400 | CHF 800 | CHF +600 (+75.1%) |",
        '| FX effect | CHF 20 | CHF 50 | CHF -30 (-60.0%) |',
        "| Change in Net worth | CHF 1'420 | CHF 850 | CHF +570 (+67.1%) |",
      ].join('\n'),
    );
    expect(profitAndLoss).not.toContain('Other balance changes');
    expect(profitAndLoss).not.toContain('Valuation effect');
  });

  it('carries the Valuation effect when a Real Estate has a value, naming no Real Estate', async () => {
    fixToday('2025-05-20');
    await householdWithEuros();
    const house = await createRealEstate(t.ctx, { name: 'Qwv House' });
    await recordValuation(t.ctx, house.id, { date: '2023-01-01', amountMinor: 50_000_000 });
    await recordValuation(t.ctx, house.id, { date: '2025-03-01', amountMinor: 52_000_000 });

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // The house went from 500,000.00 to 520,000.00 within the Period, and kept its value over
    // the Comparison period. It explains its part of Net worth's change, leaving nothing else.
    const profitAndLoss = section(text, 'Profit and loss');
    expect(profitAndLoss).toContain(
      [
        '| FX effect | CHF 20 | CHF 50 | CHF -30 (-60.0%) |',
        "| Valuation effect | CHF 20'000 | CHF 0 |",
      ].join('\n'),
    );
    expect(profitAndLoss).toContain("| Change in Net worth | CHF 21'420 | CHF 850 |");
    expect(profitAndLoss).not.toContain('Other balance changes');
    expect(profitAndLoss).not.toMatch(/Qwv/);
  });

  it('carries Other balance changes when not zero, naming no Account or Bank', async () => {
    fixToday('2025-05-20');
    await householdWithEuros();
    const bank = await createBank(t.ctx, { name: 'Qwv Trust' });
    await createAccount(t.ctx, {
      bankId: bank.id,
      name: 'Qwv Reserve',
      currency: 'CHF',
      kind: 'savings',
      importFormat: null,
      openingDate: '2025-01-15',
      openingBalanceMinor: 30_000,
    });

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // The reserve opened within the Period with 300.00: neither a flow nor FX.
    const profitAndLoss = section(text, 'Profit and loss');
    expect(profitAndLoss).toContain(
      [
        '| FX effect | CHF 20 | CHF 50 | CHF -30 (-60.0%) |',
        '| Other balance changes | CHF 300 | CHF 0 |',
      ].join('\n'),
    );
    expect(profitAndLoss).toContain("| Change in Net worth | CHF 1'720 | CHF 850 |");
    // Only the Account balances section lists Accounts by name; never a Bank or IBAN.
    expect(profitAndLoss).not.toMatch(/Qwv|EUR/);
    expect(withoutEurFxRate(text)).not.toMatch(/Qwv Bank|Qwv Trust|FR76|EUR/);
  });

  it('carries the FX effect and the change in Net worth over the Card Period when pinned', async () => {
    fixToday('2025-05-20');
    await householdWithEuros();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY, { 'profit-and-loss': 'year-to-date' });

    // Since the end of 2024 the euro went from 0.96 to 0.97 (+10.00), and over the same days of
    // 2024 from 0.92 to 0.95 (+30.00). Net cash flow 199.90 against 799.60.
    const profitAndLoss = section(text, 'Profit and loss');
    expect(profitAndLoss).toContain('| FX effect | CHF 10 | CHF 30 | CHF -20 (-66.7%) |');
    expect(profitAndLoss).toContain(
      '| Change in Net worth | CHF 210 | CHF 830 | CHF -620 (-74.7%) |',
    );
  });

  it("matches Analytics' own Profit and loss figures", async () => {
    fixToday('2025-05-20');
    const account = await household();
    await seedClassified(t.ctx, account, [{ bookingDate: '2025-04-02', amountMinor: -4_550 }]);

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);
    const { rows } = await loadSection(t.ctx, MONTHLY, 'profitAndLoss');

    const profitAndLoss = section(text, 'Profit and loss');
    expect(rows.map((row) => row.id)).toContain('unclassified');
    for (const row of rows) {
      expect(profitAndLoss).toContain(`| ${row.label} | ${chf(row.value)} |`);
    }
  });

  it("matches Analytics' own pinned Profit and loss, its Comparison period included", async () => {
    fixToday('2025-05-20');
    await household();
    const pins = { 'profit-and-loss': 'year-to-date' } as const;

    const text = await buildCritiquePrompt(t.ctx, MONTHLY, pins);
    const { rows, isPinned } = await loadSection(t.ctx, MONTHLY, 'profitAndLoss', pins);

    // Year to date, read from 1 January, is compared with the same days a year earlier.
    const profitAndLoss = section(text, 'Profit and loss');
    expect(isPinned).toBe(true);
    expect(rows.find((row) => row.id === 'income')?.change?.label).toBe('vs 1 Jan – 20 May 2024');
    expect(profitAndLoss).toContain('Comparison period: 1 Jan – 20 May 2024.');
    for (const { label, value, earlier, change } of rows) {
      const compared = `${earlier === null ? 'n/a' : chf(earlier)} | ${change ? changeInWords(change) : 'n/a'}`;
      expect(profitAndLoss).toContain(`| ${label} | ${chf(value)} | ${compared} |`);
    }
  });

  it('states the spending insight about the last complete month, labelled with that month', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // The months from June 2024, the first with income or expense, to April 2025 are complete:
    // April spent nothing against an average of 30.06 over the ten before it, and 899.40 of the
    // 1,200.00 that came in was kept (75%).
    expect(section(text, 'Spending insights')).toBe(
      [
        '## Spending insights',
        '',
        "Month: Apr 2025, the last complete month. This section does not follow the Period: it sets that month's spending against the complete months before it. Spending is Expense plus the money out still Unclassified, shown as a positive amount.",
        '',
        'Apr 2025 came in 100% below the average of the 10 months before. Over these 11 months you kept 75% of what came in.',
        '',
        '- Spending in Apr 2025: CHF 0.',
        '- Monthly average of the 10 complete months before it: CHF 30.',
      ].join('\n'),
    );
  });

  it('says why there is no spending insight without two complete months', async () => {
    fixToday('2025-05-20');
    const living = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
    const rent = await createCategory(t.ctx, { groupId: living.id, name: 'Rent' });
    const account = await everyday();
    await seedClassified(t.ctx, account, [
      { bookingDate: '2025-04-03', amountMinor: -10_000, classify: { categoryId: rent.id } },
    ]);

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    expect(section(text, 'Spending insights')).toBe(
      [
        '## Spending insights',
        '',
        'Not enough complete months yet to compare: the insight needs two.',
      ].join('\n'),
    );
  });

  it("states the Key figures in whole francs, with the Period's and the Comparison period's dates", async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // Net worth 2,199.50 rounds up to 2,200; 500.50 more than at the end of April, +29.5% on
    // 1,699.00. Net cash flow 1,399.90 over the Period, 600.30 more than the 799.60 of the 365
    // days before it, +75.1%.
    expect(section(text, 'Key figures')).toBe(
      [
        '## Key figures',
        '',
        'Period: Last 12 months, 21 May 2024 – 20 May 2025 (today).',
        '',
        "- Net worth today: CHF 2'200.",
        "  Change since the Period's start, 21 May 2024: CHF +1'400 (+175.1%).",
        '  Change since 30 Apr 2025, the end of the previous Interval: CHF +501 (+29.5%).',
        "- Net cash flow over the Period: CHF 1'400.",
        '  Comparison period: 22 May 2023 – 20 May 2024.',
        '  Change vs the Comparison period: CHF +600 (+75.1%).',
      ].join('\n'),
    );
  });

  it('states the Key figures as Analytics reports them for the same inputs', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);
    const { figures } = await loadSection(t.ctx, MONTHLY, 'keyFigures');

    const [netWorth, netCashFlow] = figures;
    expect(netWorth?.id).toBe('netWorth');
    expect(netCashFlow?.id).toBe('netCashFlow');
    // The Card's change lines name the same dates the prompt spells out.
    expect(netWorth?.change?.label).toBe('vs 30 Apr');
    expect(netCashFlow?.change?.label).toBe('vs 22 May 2023 – 20 May 2024');
    expect(section(text, 'Key figures')).toContain(
      [
        `- Net worth today: ${chf(netWorth!.value)}.`,
        `  Change since the Period's start, 21 May 2024: ${changeInWords(netWorth!.periodChange!)}.`,
        `  Change since 30 Apr 2025, the end of the previous Interval: ${changeInWords(netWorth!.change!)}.`,
        `- Net cash flow over the Period: ${chf(netCashFlow!.value)}.`,
        '  Comparison period: 22 May 2023 – 20 May 2024.',
        `  Change vs the Comparison period: ${changeInWords(netCashFlow!.change!)}.`,
      ].join('\n'),
    );
  });

  it('says why Net cash flow is not compared when the Transactions start too late', async () => {
    fixToday('2025-05-20');
    const account = await everyday();
    await seedClassified(t.ctx, account, [
      { bookingDate: '2025-02-03', amountMinor: 40_000 },
      { bookingDate: '2025-05-02', amountMinor: -10_000 },
    ]);

    const text = await buildCritiquePrompt(t.ctx, presetPeriod('year-to-date'));

    // Year to date is cut to the first Transaction, so it is compared with as many days just
    // before it, where there are none.
    const keyFigures = section(text, 'Key figures');
    expect(keyFigures).toContain('Period: Year to date, 3 Feb – 20 May 2025 (today).');
    expect(keyFigures).toContain(
      [
        '- Net cash flow over the Period: CHF 300.',
        '  Not compared: Transactions start 3 Feb 2025.',
      ].join('\n'),
    );
    expect(keyFigures).not.toContain('Comparison period');
  });

  it('says why the flows are not compared when only the change in Net worth is', async () => {
    fixToday('2025-05-20');
    const bank = await createBank(t.ctx, { name: 'Zyx Bank' });
    const account = await createAccount(t.ctx, {
      bankId: bank.id,
      name: 'Everyday',
      currency: 'CHF',
      kind: 'current',
      importFormat: null,
      openingDate: '2024-01-01',
      openingBalanceMinor: 100_000,
    });
    await seedClassified(t.ctx, account, [
      { bookingDate: '2025-01-10', amountMinor: 10_000 },
      { bookingDate: '2025-04-10', amountMinor: 50_000 },
    ]);

    const text = await buildCritiquePrompt(t.ctx, presetPeriod('quarter-to-date'));

    // The quarter to date is compared with 1 Jan – 19 Feb, but the Transactions start on
    // 10 January, under nine tenths of it: the flows are not compared. The Account opened in 2024,
    // so Net worth still compares: 1,000.00 to 1,100.00 then, 1,100.00 to 1,600.00 now.
    const profitAndLoss = section(text, 'Profit and loss');
    expect(profitAndLoss).toContain(
      [
        'Period: Quarter to date, 1 Apr – 20 May 2025 (today).',
        'Comparison period: 1 Jan – 19 Feb 2025.',
        'Not compared: Transactions start 10 Jan 2025, so the rows down to Net cash flow show n/a.',
      ].join('\n'),
    );
    expect(profitAndLoss).toContain('| Net cash flow | CHF 500 | n/a | n/a |');
    expect(profitAndLoss).toContain(
      '| Change in Net worth | CHF 500 | CHF 100 | CHF +400 (+400.0%) |',
    );
  });

  it('tables Income, Expense, Profit and Net cash flow per Interval, partial ones marked', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // The Period starts on 21 May 2024, so May 2024 is cut short; May 2025 is still running.
    // Groceries of 300.60 round to 301; the bonus of 500.50 rounds half away from zero to 501.
    const quiet = (month: string) => `| ${month} | CHF 0 | CHF 0 | CHF 0 | CHF 0 |`;
    expect(section(text, 'Profit per interval')).toContain(
      [
        'Period: Last 12 months, 21 May 2024 – 20 May 2025 (today).',
        'Amounts are signed as booked: Income positive, Expense negative.',
        '',
        '| Interval | Income | Expense | Profit | Net cash flow |',
        '| --- | ---: | ---: | ---: | ---: |',
        quiet('May 2024 (partial)'),
        "| Jun 2024 | CHF 1'200 | CHF 0 | CHF 1'200 | CHF 1'200 |",
        ...['Jul 2024', 'Aug 2024', 'Sep 2024', 'Oct 2024', 'Nov 2024', 'Dec 2024'].map(quiet),
        ...['Jan 2025', 'Feb 2025'].map(quiet),
        '| Mar 2025 | CHF 0 | CHF -301 | CHF -301 | CHF -301 |',
        quiet('Apr 2025'),
        '| May 2025 to date | CHF 501 | CHF 0 | CHF 501 | CHF 501 |',
      ].join('\n'),
    );
  });

  it("states Profit's best, weakest and average complete Interval, partial ones left out", async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // Eleven complete months, June 2024 to April 2025: 1,200.00 - 300.60 = 899.40 over 11 is
    // 81.76, so 82. The bonus in the running May 2025 is neither ranked nor averaged.
    expect(section(text, 'Profit per interval')).toMatch(
      new RegExp(
        [
          'Profit across the complete Intervals:',
          "- Best month: Jun 2024 \\(CHF 1'200\\)\\.",
          '- Weakest month: Mar 2025 \\(CHF -301\\)\\.',
          '- Monthly average: CHF 82\\.$',
        ].join('\\n'),
      ),
    );
  });

  it('reads and labels the per-Interval table over its Card Period when pinned', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY, {
      'profit-per-interval': 'this-year-and-last-1',
    });

    // Pinned to Since 2024, by quarter, from 1 Jan 2024; the page reads the last 12 months.
    const perInterval = section(text, 'Profit per interval');
    expect(perInterval).toContain(
      'Card Period (pinned on this Card): Since 2024, 1 Jan 2024 – 20 May 2025 (today).',
    );
    expect(perInterval).toContain("| Q1 2024 | CHF 1'000 | CHF 0 | CHF 1'000 | CHF 1'000 |");
    expect(perInterval).toContain("| Q2 2024 | CHF 1'200 | CHF -200 | CHF 1'000 | CHF 1'000 |");
    expect(perInterval).toContain('| Q2 2025 to date | CHF 501 | CHF 0 | CHF 501 | CHF 501 |');
    expect(section(text, 'Key figures')).toContain('Period: Last 12 months');
  });

  it('shows no day-by-day Income vs. expense, even over All time', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, presetPeriod('all-time'));

    expect(headings(text)).not.toContain('Income vs. expense');
    expect(text).not.toMatch(
      /\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \|/,
    );
    expect(text).not.toMatch(/^\| \d{4}-\d{2}-\d{2} /m);
  });

  it("matches the Profit per interval Card's figures for the same inputs", async () => {
    fixToday('2025-05-20');
    await household();
    const pins = { 'profit-per-interval': 'this-year-and-last-4' } as const;

    const text = await buildCritiquePrompt(t.ctx, MONTHLY, pins);
    const card = await loadSection(t.ctx, MONTHLY, 'profitPerInterval', pins);

    const tableRows = section(text, 'Profit per interval')
      .split('\n')
      .filter(
        (line) =>
          line.startsWith('| ') && !line.startsWith('| Interval') && !line.startsWith('| ---'),
      );
    const row = (key: string) => card.heatmap.rows.find((candidate) => candidate.key === key)!;
    expect(tableRows).toEqual(
      card.heatmap.columns.map((column, c) => {
        const at = (key: string) => chf(row(key).cells[c]?.value ?? 0);
        return `| ${column.fullLabel} | ${at('income')} | ${at('expense')} | ${at('profit')} | ${at('netCashFlow')} |`;
      }),
    );
    expect(card.heatmap.columns.map((column) => column.fullLabel)).toEqual([
      '2021',
      '2022',
      '2023',
      '2024',
      '2025 to date',
    ]);
  });

  it('lists the income by Category with its share, the Unclassified money in last', async () => {
    fixToday('2025-05-20');
    const account = await household();
    await seedClassified(t.ctx, account, [
      { bookingDate: '2025-04-01', amountMinor: 29_950 },
      { bookingDate: '2025-04-02', amountMinor: -10_000 },
    ]);

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // Salary 1'200.00 + 500.50 and 299.50 Unclassified: 2'000.00 received.
    expect(section(text, 'Income by Category')).toBe(
      [
        '## Income by Category',
        '',
        'Period: Last 12 months, 21 May 2024 – 20 May 2025 (today).',
        'Comparison period: 22 May 2023 – 20 May 2024. Each "change" is against the same figure over it, in CHF, then as a % of it.',
        "Money received, with each part's share of it.",
        '',
        "- Income › Salary: CHF 1'701 (85.0%), change CHF +701 (+70.1%)",
        '',
        'Unclassified, not yet given a Category: CHF 300 (15.0%), change CHF +300',
        '',
        "Received in total: CHF 2'000, change CHF +1'000 (+100.0%)",
        'Not counted: CHF 100 of Unclassified money out, change CHF +100.',
      ].join('\n'),
    );
  });

  it('reads the income by Category over its Card Period when pinned, and says so', async () => {
    fixToday('2025-05-20');
    await household();

    const pinned = await buildCritiquePrompt(t.ctx, MONTHLY, {
      'income-by-category': 'year-to-date',
    });

    const income = section(pinned, 'Income by Category');
    expect(income).toContain('Card Period: Year to date, 1 Jan – 20 May 2025 (today), pinned');
    // Only the May bonus falls in 2025.
    expect(income).toContain('- Income › Salary: CHF 501 (100.0%)');
    expect(section(pinned, 'Spending by Category')).toContain('Period: Last 12 months,');
  });

  it('says when there is no income to break down by Category', async () => {
    fixToday('2025-05-20');
    await everyday();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    expect(section(text, 'Income by Category')).toContain('No income to break down by Category.');
  });

  it('lists the spending by Category with its share, what is still Unclassified last', async () => {
    fixToday('2025-05-20');
    const account = await household();
    await seedClassified(t.ctx, account, [{ bookingDate: '2025-04-01', amountMinor: -10_000 }]);

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // Groceries 300.60 and 100.00 Unclassified: 400.60 spent, 75.0% and 25.0% of it.
    expect(section(text, 'Spending by Category')).toBe(
      [
        '## Spending by Category',
        '',
        'Period: Last 12 months, 21 May 2024 – 20 May 2025 (today).',
        'Comparison period: 22 May 2023 – 20 May 2024. Each "change" is against the same figure over it, in CHF, then as a % of it.',
        "Money spent, shown positive, with each part's share of it.",
        '',
        '- Living › Groceries: CHF 301 (75.0%), change CHF +100 (+50.0%)',
        '',
        'Unclassified, not yet given a Category: CHF 100 (25.0%), change CHF +100',
        '',
        'Spent in total: CHF 401, change CHF +200 (+99.9%)',
      ].join('\n'),
    );
    const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');
    expect(card.total.value).toBe(-40_060);
  });

  /** Books Capital on an Account, each Category's amounts by booking date. */
  async function seedCapital(
    account: Account,
    bookings: Record<string, [string, number][]>,
  ): Promise<void> {
    const wealth = await createCategoryGroup(t.ctx, { name: 'Wealth', type: 'capital' });
    for (const [name, rows] of Object.entries(bookings)) {
      const category = await createCategory(t.ctx, { groupId: wealth.id, name });
      await seedClassified(
        t.ctx,
        account,
        rows.map(([bookingDate, amountMinor]) => ({
          bookingDate,
          amountMinor,
          rawDescription: 'ZYX CAPITAL 0099',
          classify: { categoryId: category.id, payeeName: 'Zyx Notary' },
        })),
      );
    }
  }

  it('states the Capital movements by direction, Category and Interval, with no date or Payee', async () => {
    fixToday('2025-05-20');
    const account = await household();
    await seedCapital(account, {
      Property: [
        ['2023-11-02', -2_000_000],
        ['2024-09-12', -8_000_000],
        ['2025-02-14', 30_000_000],
      ],
      Notary: [['2024-09-13', -500_000]],
      Pension: [['2023-12-01', -700_000]],
    });

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // 80'000 and 5'000 out, 300'000 in; 20'000 and 7'000 out over the Comparison period.
    expect(section(text, 'Capital movements')).toBe(
      [
        '## Capital movements',
        '',
        'Period: Last 12 months, 21 May 2024 – 20 May 2025 (today).',
        'Comparison period: 22 May 2023 – 20 May 2024. Each "change" is against the same figure over it, in CHF, then as a % of it.',
        'Capital is large one-off movements of wealth, such as a property sale or a pension buy-in. It is neither income nor expense. Transfers between our own Accounts, such as mortgage principal repaid or a 3a contribution, are not in it.',
        "Amounts are shown positive under Money out and Money in, with each part's share of its direction. Money in is never netted against money out; only the net is signed.",
        '',
        "Money out: CHF 85'000, change CHF +58'000 (+214.8%)",
        "- Wealth › Property: CHF 80'000 (94.1%), change CHF +60'000 (+300.0%)",
        "- Wealth › Notary: CHF 5'000 (5.9%), change CHF +5'000",
        "- Wealth › Pension: CHF 0, change CHF -7'000 (-100.0%)",
        '',
        "Money in: CHF 300'000, change CHF +300'000",
        "- Wealth › Property: CHF 300'000 (100.0%), change CHF +300'000",
        '',
        "Net: CHF 215'000, change CHF +242'000",
        '',
        '| Interval | Category | Money out | Money in |',
        '| --- | --- | ---: | ---: |',
        "| Sep 2024 | Wealth › Property | CHF 80'000 | CHF 0 |",
        "| Sep 2024 | Wealth › Notary | CHF 5'000 | CHF 0 |",
        "| Feb 2025 | Wealth › Property | CHF 0 | CHF 300'000 |",
        '',
        'Intervals with no Capital are left out.',
      ].join('\n'),
    );
    expect(text).not.toMatch(/zyx/i);
  });

  it('names every Capital Category, those the Card folds into "Other" included', async () => {
    fixToday('2025-05-20');
    const account = await household();
    await seedCapital(
      account,
      Object.fromEntries(
        ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].map(
          (name, i): [string, [string, number][]] => [name, [['2025-02-03', -(9 - i) * 10_000]]],
        ),
      ),
    );

    const capital = section(await buildCritiquePrompt(t.ctx, MONTHLY), 'Capital movements');

    expect(capital).toContain('- Wealth › I: CHF 100 (2.2%)');
    expect(capital).toContain('| Feb 2025 | Wealth › I | CHF 100 | CHF 0 |');
    expect(capital).not.toContain('Other');
    expect(capital).not.toContain('Money in:');
  });

  it('says when no Capital moved, over its Card Period when pinned', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY, {
      'capital-movements': 'year-to-date',
    });

    const capital = section(text, 'Capital movements');
    expect(capital).toContain('Card Period: Year to date, 1 Jan – 20 May 2025 (today), pinned');
    expect(capital).toContain('No Capital moved.');
  });

  it('says which Categories "Other" folds, largest first, a refund among them negative', async () => {
    fixToday('2025-05-20');
    const account = await household();
    const group = await createCategoryGroup(t.ctx, { name: 'Home', type: 'expense' });
    const amounts = { Rent: 90_000, Power: 80_000, Repairs: 70_000, Garden: 60_000 };
    const folded = { Tools: 1_000, Decor: 5_000, Returns: -2_000 };
    for (const [name, spent] of Object.entries({ ...amounts, ...folded })) {
      const category = await createCategory(t.ctx, { groupId: group.id, name });
      await seedClassified(t.ctx, account, [
        {
          bookingDate: '2025-04-01',
          amountMinor: -spent,
          classify: { categoryId: category.id, payeeName: 'Zyx Shop' },
        },
      ]);
    }

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // Groceries' 300.60 is the fifth and last named; 50.00 - 20.00 + 10.00 is Other's 40.00.
    expect(section(text, 'Spending by Category')).toContain(
      [
        '- Living › Groceries: CHF 301 (9.0%), change CHF +100 (+50.0%)',
        '- Other, 3 smaller Categories together: CHF 40 (1.2%), change CHF +40',
        '  - Home › Decor: CHF 50, change CHF +50',
        '  - Home › Returns: CHF -20, change CHF -20',
        '  - Home › Tools: CHF 10, change CHF +10',
        '',
        "Spent in total: CHF 3'341, change CHF +3'140",
      ].join('\n'),
    );
  });

  it('lists a Category only the Comparison period has, over a Period with none of its own', async () => {
    fixToday('2025-05-20');
    const account = await household();
    await seedCapital(account, { Property: [['2025-03-25', -8_000_000]] });
    await seedClassified(t.ctx, account, [
      { bookingDate: '2025-04-01', amountMinor: -10_000 },
      { bookingDate: '2025-04-02', amountMinor: 5_000 },
    ]);

    const text = await buildCritiquePrompt(t.ctx, presetPeriod('rolling-30-days'), {
      'income-by-category': 'rolling-60-days',
      'spending-by-category': 'rolling-60-days',
      'capital-movements': 'rolling-30-days',
    });

    // The last 30 days, from 21 April, against the 30 before them, from 22 March.
    const capital = section(text, 'Capital movements');
    expect(capital).toContain('Comparison period: 22 Mar – 20 Apr 2025.');
    expect(capital).toContain('No Capital moved.');
    expect(capital).toContain("Money out: CHF 0, change CHF -80'000 (-100.0%)");
    expect(capital).toContain("- Wealth › Property: CHF 0, change CHF -80'000 (-100.0%)");
    expect(capital).toContain("Net: CHF 0, change CHF +80'000 (+100.0%)");
    expect(capital).not.toContain('| Interval |');
    // Pinned, each ring has its own Comparison period: the 60 days before 22 March.
    const spending = section(text, 'Spending by Category');
    expect(spending).toContain('- Living › Groceries: CHF 0, change CHF -301 (-100.0%)');
    expect(spending).toContain(
      'Unclassified, not yet given a Category: CHF 100 (100.0%), change CHF +100',
    );
    expect(spending).toContain('Spent in total: CHF 100, change CHF -201 (-66.7%)');
    expect(section(text, 'Income by Category')).toContain(
      'Received in total: CHF 551, change CHF +551',
    );
  });

  it('gives no changes, and says why, when Transactions start too late to compare', async () => {
    fixToday('2025-05-20');
    const account = await household();
    await seedCapital(account, { Property: [['2024-09-12', -8_000_000]] });

    const text = await buildCritiquePrompt(t.ctx, presetPeriod('all-time'));

    for (const name of ['Income by Category', 'Spending by Category', 'Capital movements']) {
      expect(section(text, name)).toMatch(/^Not compared: Transactions start .+\.$/m);
      expect(section(text, name)).not.toContain(', change ');
    }
  });

  it('reads the spending by Category over its Card Period when pinned, and says so', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY, {
      'spending-by-category': 'year-to-date',
    });

    // Only the March groceries fall in 2025; the Key figures still read the page's Period.
    const spending = section(text, 'Spending by Category');
    expect(spending).toContain(
      "Card Period: Year to date, 1 Jan – 20 May 2025 (today), pinned instead of the page's Period.",
    );
    expect(spending).toContain('- Living › Groceries: CHF 301 (100.0%)');
    expect(spending).not.toContain('Unclassified');
    expect(section(text, 'Key figures')).toContain('Period: Last 12 months,');
  });

  it("lists each Account's balance today in CHF alone, a foreign one converted", async () => {
    fixToday('2025-05-20');
    await household();
    const bank = await createBank(t.ctx, { name: 'Qwv Bank' });
    const foreign = (name: string, currency: string, iban: string) =>
      createAccount(t.ctx, {
        bankId: bank.id,
        name,
        currency,
        iban,
        kind: 'current',
        importFormat: 'ubs_csv',
        openingBalanceMinor: 0,
      });
    const travel = await foreign('Travel money', 'EUR', 'FR76 3000 6000 0112 3456 7890 189');
    const trip = await foreign('Trip fund', 'USD', 'DE89 3704 0044 0532 0130 00');
    await seedEurRates(t.ctx, [['2025-05-20', '0.9500']]);
    await seedClassified(t.ctx, travel, [{ bookingDate: '2025-05-02', amountMinor: 12_345 }]);
    await seedClassified(t.ctx, trip, [{ bookingDate: '2025-05-03', amountMinor: 45_678 }]);

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // EUR 123.45 at 0.95 is CHF 117.28; USD has no FX rate, so it is left out of the total
    // (2,199.50 + 117.28), as on the page.
    expect(section(text, 'Account balances in CHF')).toBe(
      [
        '## Account balances in CHF',
        '',
        "Today, 20 May 2025, each Account converted to CHF at today's FX rate.",
        '',
        "- Everyday: CHF 2'200",
        '- Travel money: CHF 117',
        '- Trip fund: no FX rate today, so left out of the total',
        '',
        "Liquid assets: CHF 2'317",
        "Net worth: CHF 2'317",
      ].join('\n'),
    );
    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');
    expect(card.net.total).toBe(231_678);
    expect(withoutEurFxRate(text)).not.toMatch(/EUR|USD|123|457|Qwv|FR76|DE89/);
  });

  it('adds the Real Estate subtotal to Net worth, naming no Real Estate', async () => {
    fixToday('2025-05-20');
    await household();
    const house = await createRealEstate(t.ctx, { name: 'Qwv House' });
    await recordValuation(t.ctx, house.id, { date: '2023-01-01', amountMinor: 500_000_00 });
    const sold = await createRealEstate(t.ctx, { name: 'Qwv Chalet' });
    await recordValuation(t.ctx, sold.id, { date: '2023-01-01', amountMinor: 200_000_00 });
    await recordValuation(t.ctx, sold.id, { date: '2024-01-01', amountMinor: 0 });

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // As on the Card: the sold Chalet is worth zero, so only the house counts.
    const balances = section(text, 'Account balances in CHF');
    expect(balances).toContain(
      ["Liquid assets: CHF 2'200", "Real Estate: CHF 500'000", "Net worth: CHF 502'200"].join('\n'),
    );
    expect(balances).not.toMatch(/Qwv/);
  });

  it('counts Life policies in Liquid assets and Locked, naming no Life policy or Holder', async () => {
    fixToday('2025-05-20');
    await household();
    await seedLifePolicy(t.ctx, 'Qwv Free', false, [['2024-12-31', 15_000_00]]);
    await seedLifePolicy(t.ctx, 'Qwv Tied', true, [['2024-12-31', 40_000_00]]);

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    const balances = section(text, 'Account balances in CHF');
    expect(balances).toContain(
      ["Liquid assets: CHF 17'200", "Locked: CHF 40'000", "Net worth: CHF 57'200"].join('\n'),
    );
    // The Account lines alone don't add up to the subtotals, so the prompt says why.
    expect(balances).toContain(
      'Liquid assets and Locked also count Life policies at their surrender value, not listed here.',
    );
    expect(text).not.toMatch(/Qwv/);
  });

  it('says nothing of Life policies when none is worth more than zero', async () => {
    fixToday('2025-05-20');
    await household();
    await seedLifePolicy(t.ctx, 'Closed', true, [
      ['2023-12-31', 8_000_00],
      ['2024-12-31', 0],
    ]);

    const text = withoutFinancialHealth(await buildCritiquePrompt(t.ctx, MONTHLY));

    expect(text).not.toMatch(/Life polic|Locked/);
  });

  it('states the Pension asset total beside Net worth, naming no Holder or Pension asset', async () => {
    fixToday('2025-05-20');
    await household();
    await seedPensionAsset(t.ctx, 'Qwv Fund', [['2024-12-31', 300_000_00]]);
    await seedPensionAsset(t.ctx, 'Qwv Vested', [['2024-12-31', 50_000_00]]);

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    expect(section(text, 'Account balances in CHF')).toContain(
      [
        "Net worth: CHF 2'200",
        "Pension assets, before tax and not counted in Net worth: CHF 350'000",
      ].join('\n'),
    );
    expect(text).not.toMatch(/Qwv/);
    // No figure of one Holder's.
    expect(text).not.toMatch(/300'000|50'000(?!\d)(?<!350'000)/);
  });

  it('says nothing of Pension assets when none is worth more than zero', async () => {
    fixToday('2025-05-20');
    await household();
    await seedPensionAsset(t.ctx, 'Fund', [
      ['2023-12-31', 300_000_00],
      ['2024-12-31', 0],
    ]);

    expect(await buildCritiquePrompt(t.ctx, MONTHLY)).not.toMatch(/pension/i);
  });

  it('states the Pension asset total with nothing else recorded', async () => {
    fixToday('2025-05-20');
    await seedPensionAsset(t.ctx, 'Fund', [['2024-12-31', 300_000_00]]);

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    expect(section(text, 'Account balances in CHF')).toContain(
      [
        'Net worth: CHF 0',
        "Pension assets, before tax and not counted in Net worth: CHF 300'000",
      ].join('\n'),
    );
  });

  it('states Liquid assets and Locked apart, with the figures of the Card', async () => {
    fixToday('2025-05-20');
    await household();
    const bank = await createBank(t.ctx, { name: 'Qwv Bank' });
    await createAccount(t.ctx, {
      bankId: bank.id,
      name: 'Retirement',
      currency: 'CHF',
      kind: '3a',
      openingBalanceMinor: 40_000_00,
    });

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    expect(section(text, 'Account balances in CHF')).toContain(
      ["Liquid assets: CHF 2'200", "Locked: CHF 40'000", "Net worth: CHF 42'200"].join('\n'),
    );
    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');
    expect(card.liquidAssets.total).toBe(219_950);
    expect(card.locked.total).toBe(40_000_00);
    expect(card.net.total).toBe(4_219_950);
  });

  it('states no Liquid assets when every Account is Locked, as the Card shows none', async () => {
    fixToday('2025-05-20');
    const bank = await createBank(t.ctx, { name: 'Qwv Bank' });
    await createAccount(t.ctx, {
      bankId: bank.id,
      name: 'Retirement',
      currency: 'CHF',
      kind: '3a',
      openingBalanceMinor: 40_000_00,
    });

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    const balances = section(text, 'Account balances in CHF');
    expect(balances).toContain(["Locked: CHF 40'000", "Net worth: CHF 40'000"].join('\n'));
    expect(balances).not.toContain('Liquid assets');
  });

  it('never names a Payee, a Bank, an IBAN or a Transaction', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    expect(text).not.toMatch(/Zyx/);
    expect(text).not.toContain('CH93');
    expect(text).not.toContain('0042');
  });

  it('states the EUR FX rate over the Period: its start, end and change, each rate with its date', async () => {
    fixToday('2025-05-20');
    await householdWithEuros();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    // In effect on 21 May 2024: 0.95 (from 1 May 2024); newest: 0.97 (1 May 2025). 0.97 ÷ 0.95 − 1.
    expect(section(text, 'EUR FX rate')).toBe(
      [
        '## EUR FX rate',
        '',
        'Period: Last 12 months, 21 May 2024 – 20 May 2025 (today).',
        'CHF per 1 EUR, as the European Central Bank publishes it.',
        '',
        '- Start: 0.9500, the rate of 1 May 2024.',
        '- End: 0.9700, the rate of 1 May 2025.',
        '- Change: +2.1%.',
      ].join('\n'),
    );
  });

  it('reads and labels the EUR FX rate over its Card Period when pinned', async () => {
    fixToday('2025-05-20');
    await householdWithEuros();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY, { 'eur-fx-rate': 'year-to-date' });

    // In effect on 1 Jan 2025: 0.96 (from 1 Dec 2024); newest: 0.97. 0.97 ÷ 0.96 − 1 is +1.04%.
    const eurFxRate = section(text, 'EUR FX rate');
    expect(eurFxRate).toContain(
      "Card Period: Year to date, 1 Jan – 20 May 2025 (today), pinned instead of the page's Period.",
    );
    expect(eurFxRate).toContain(
      [
        '- Start: 0.9600, the rate of 1 Dec 2024.',
        '- End: 0.9700, the rate of 1 May 2025.',
        '- Change: +1.0%.',
      ].join('\n'),
    );
    expect(section(text, 'Key figures')).toContain('Period: Last 12 months');
  });

  it('says there is no FX rate for the Period when none is stored', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    const eurFxRate = section(text, 'EUR FX rate');
    expect(eurFxRate).toContain('Period: Last 12 months, 21 May 2024 – 20 May 2025 (today).');
    expect(eurFxRate).toContain('No FX rate for the Period.');
    expect(eurFxRate).not.toMatch(/Start|End|Change/);
  });

  it('says there is no FX rate for the Card Period when pinned and none is stored', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY, { 'eur-fx-rate': 'year-to-date' });

    const eurFxRate = section(text, 'EUR FX rate');
    expect(eurFxRate).toContain('Card Period: Year to date, 1 Jan – 20 May 2025 (today), pinned');
    expect(eurFxRate).toContain('No FX rate for the Card Period.');
  });
});
