import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, seedClassified, seedEarlyStart } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { MONTHLY } from '@test/support/periods';
import { presetPeriod } from '@/lib/analytics/period';
import { createAccount, type Account } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { buildCritiquePrompt } from './critique-prompt';
import { chf } from './critique-prompt/words';

/** The Critique prompt (GLOSSARY, ADR-0040; spec #411, ticket #412). */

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

/** The prompt's `##` headings, in order. */
const headings = (text: string) => [...text.matchAll(/^## (.+)$/gm)].map((match) => match[1]);

/** One `##` section's text, its heading included, up to the next one or the end. */
function section(text: string, heading: string): string {
  const start = text.indexOf(`## ${heading}\n`);
  if (start < 0) throw new Error(`No "${heading}" section in:\n${text}`);
  const next = text.indexOf('\n## ', start + 1);
  return text.slice(start, next < 0 ? undefined : next).trim();
}

describe('Critique prompt', () => {
  it('opens with the fixed preamble, then the sections in page order', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    const preamble = text.slice(0, text.indexOf('\n## '));
    expect(preamble).toMatch(/^Please critique the finances of a Swiss household/);
    expect(preamble).toContain('Swiss francs (CHF), rounded to whole francs');
    expect(preamble).toContain('spending, savings and trends');
    expect(preamble).toContain('data gap');
    expect(headings(text)).toEqual(['Key figures', 'Profit and loss', 'Spending insights']);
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
        "| Income | CHF 1'701 | CHF 1'000 | +CHF 701 (+70.1%) |",
        '| Expense | CHF 301 | CHF 200 | +CHF 100 (+50.0%) |',
        "| Profit | CHF 1'400 | CHF 800 | +CHF 600 (+75.1%) |",
        '| Capital | CHF 0 | CHF 0 | CHF 0 |',
        "| Net cash flow | CHF 1'400 | CHF 800 | +CHF 600 (+75.1%) |",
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
        "Month: Apr 2025, the last complete month. This section does not follow the Period: it sets that month's spending against the complete months before it. Spending is shown as a positive amount.",
        '',
        'Spending is easing. Apr 2025 came in 100% below your monthly average. Over these 11 months you kept 75% of what came in.',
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
        'Comparison period: 22 May 2023 – 20 May 2024.',
        '',
        "- Net worth today: CHF 2'200. Change: +CHF 501 (+29.5%) vs 30 Apr, the end of the previous Interval.",
        "- Net cash flow over the Period: CHF 1'400. Change: +CHF 600 (+75.1%) vs the Comparison period.",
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
      '- Net cash flow over the Period: CHF 300. Not compared: Transactions start 3 Feb 2025.',
    );
  });

  it('never names a Payee, a Bank, an IBAN or a Transaction', async () => {
    fixToday('2025-05-20');
    await household();

    const text = await buildCritiquePrompt(t.ctx, MONTHLY);

    expect(text).not.toMatch(/Zyx/);
    expect(text).not.toContain('CH93');
    expect(text).not.toContain('0042');
  });
});
