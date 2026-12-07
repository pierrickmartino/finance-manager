import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, seedClassified, seedEarlyStart } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { MONTHLY } from '@test/support/periods';
import { presetPeriod } from '@/lib/analytics/period';
import { createAccount, type Account } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { buildCritiquePrompt } from './critique-prompt';

/** The Critique prompt (GLOSSARY, ADR-0040; spec #411, tickets #412 and #414). */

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
    expect(headings(text)).toEqual([
      'Key figures',
      'Account balances in CHF',
      'Spending by Category',
    ]);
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
        "Money spent, shown positive, with each part's share of it.",
        '',
        '- Living › Groceries: CHF 301 (75.0%)',
        '',
        'Unclassified, not yet given a Category: CHF 100 (25.0%)',
        '',
        'Spent in total: CHF 401',
      ].join('\n'),
    );
    const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');
    expect(card.total.value).toBe(-40_060);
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
        "Total: CHF 2'317",
      ].join('\n'),
    );
    const card = await loadSection(t.ctx, MONTHLY, 'accountBalances');
    expect(card.strip.total).toBe(231_678);
    expect(text).not.toMatch(/EUR|USD|123|457|Qwv|FR76|DE89/);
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
