import { describe, expect, it } from 'vitest';
import type { ReportQuery } from '@/server/services/reporting/query';
import {
  changeWorking,
  drillFilterLine,
  drillHeadline,
  leftOutForFx,
  type DrillNumber,
} from './drill-summary';
import type { FilterChoices } from './query-filters';
import { DEFAULT_REPORT_QUERY } from './report-params';

/** CHF in whole francs with a thousands comma, like the examples in the spec. */
const chf = (minor: number) => `CHF ${(minor / 100).toLocaleString('en-US')}`;

const number = (more: Partial<DrillNumber>): DrillNumber => ({
  measure: 'sum',
  averagePer: 'month',
  value: null,
  periodCount: 12,
  total: 0,
  sumChfMinor: null,
  ...more,
});

describe('drillHeadline', () => {
  it('states a sum as its Transactions and their total', () => {
    expect(drillHeadline(number({ total: 14, sumChfMinor: 124_000, value: 124_000 }), chf)).toBe(
      '14 Transactions, total CHF 1,240',
    );
  });

  it('states a count as its Transactions', () => {
    expect(
      drillHeadline(number({ measure: 'count', total: 14, sumChfMinor: 124_000, value: 14 }), chf),
    ).toBe('14 Transactions');
    expect(drillHeadline(number({ measure: 'count', total: 1, value: 1 }), chf)).toBe(
      '1 Transaction',
    );
  });

  it('works an average out: the sum over its periods', () => {
    const average = number({ measure: 'average', total: 20, sumChfMinor: 360_000, value: 30_000 });
    expect(drillHeadline(average, chf)).toBe('CHF 3,600 ÷ 12 months = CHF 300 / month');
    expect(
      drillHeadline({ ...average, averagePer: 'quarter', periodCount: 1, value: 360_000 }, chf),
    ).toBe('CHF 3,600 ÷ 1 quarter = CHF 3,600 / quarter');
  });

  it('says so when no Transaction falls in the cell', () => {
    expect(drillHeadline(number({}), chf)).toBe('No Transactions');
    expect(drillHeadline(number({ measure: 'average' }), chf)).toBe('No Transactions');
  });
});

describe('changeWorking', () => {
  it('works a change out from two months: the newest over the one before', () => {
    const months = [
      { label: 'March', sumChfMinor: 124_000 },
      { label: 'February', sumChfMinor: 110_700 },
    ];

    expect(changeWorking(months, chf)).toBe('March CHF 1,240 · February CHF 1,107 → +12%');
  });

  it('compares the newest month with the average of the months before, as the insight does', () => {
    const months = [
      { label: 'Mar', sumChfMinor: 30_000 },
      { label: 'Feb', sumChfMinor: 90_000 },
      { label: 'Jan', sumChfMinor: 60_000 },
    ];

    expect(changeWorking(months, chf)).toBe(
      'Mar CHF 300 · Feb CHF 900 · Jan CHF 600 · average before CHF 750 → −60%',
    );
  });

  it('states spending as positive amounts, as the insight speaks of it', () => {
    // Spending is negative; Mar spent 300 against an average of 750 before: 60% below.
    const months = [
      { label: 'Mar', sumChfMinor: -30_000 },
      { label: 'Feb', sumChfMinor: -90_000 },
      { label: 'Jan', sumChfMinor: -60_000 },
    ];

    expect(changeWorking(months, chf)).toBe(
      'Mar CHF 300 · Feb CHF 900 · Jan CHF 600 · average before CHF 750 → −60%',
    );
  });

  it('has nothing to work out from a single month', () => {
    expect(changeWorking([{ label: 'Mar', sumChfMinor: 1 }], chf)).toBeNull();
  });
});

const CHOICES: FilterChoices = {
  accounts: [
    { id: 'a1', bankName: 'UBS', name: 'Household', currency: 'CHF' },
    { id: 'a2', bankName: 'Revolut', name: 'Travel', currency: 'EUR' },
  ],
  groups: [{ id: 'g1', name: 'Food', categories: [{ id: 'c1', name: 'Groceries' }] }],
  payees: [{ id: 'p1', name: 'Migros' }],
  tags: [{ id: 't1', name: 'Holiday' }],
};

const query = (more: Partial<ReportQuery>): ReportQuery => ({ ...DEFAULT_REPORT_QUERY, ...more });

/** An ISO date as dd.mm.yyyy. */
const isoAsSwiss = (iso: string) => iso.split('-').reverse().join('.');

describe('drillFilterLine', () => {
  it('with no filters: the period, Capital and Transfers left out', () => {
    expect(drillFilterLine(query({}), CHOICES, '1 Jan 2025 to 31 Mar 2025')).toEqual([
      '1 Jan 2025 to 31 Mar 2025',
      'Capital left out',
      'Transfers left out',
    ]);
  });

  it('lists every filter of the query, by name, and nothing else', () => {
    const filtered = query({
      filters: {
        accountIds: ['a1', 'a2'],
        categoryGroupIds: ['g1'],
        categoryIds: ['c1'],
        payeeIds: ['p1'],
        tagIds: ['t1'],
        categoryGroupTypes: ['expense'],
        currencies: ['EUR'],
      },
    });

    expect(drillFilterLine(filtered, CHOICES, 'Q1 2025')).toEqual([
      'Q1 2025',
      'Accounts: UBS · Household, Revolut · Travel',
      'Category groups: Food',
      'Categories: Food › Groceries',
      'Payees: Migros',
      'Tags: Holiday',
      'Category group types: Expense',
      'Currencies: EUR',
      'Capital left out',
      'Transfers left out',
    ]);
  });

  it('names the one direction of Unclassified a query keeps', () => {
    const spent = query({
      filters: {
        categoryGroupTypes: ['expense'],
        includeUnclassified: true,
        unclassifiedDirection: 'out',
      },
    });

    expect(drillFilterLine(spent, CHOICES, 'Q1 2025')[1]).toBe(
      'Category group types: Expense, Unclassified (money out)',
    );
  });

  it('names Unclassified among the Category group types, and money in or out', () => {
    const beside = query({
      filters: { categoryGroupTypes: ['expense'], includeUnclassified: true, direction: 'out' },
    });
    const alone = query({ filters: { includeUnclassified: true, direction: 'in' } });

    expect(drillFilterLine(beside, CHOICES, 'Q1 2025')).toEqual([
      'Q1 2025',
      'Category group types: Expense, Unclassified',
      'Money out',
      'Capital left out',
      'Transfers left out',
    ]);
    expect(drillFilterLine(alone, CHOICES, 'Q1 2025')).toEqual([
      'Q1 2025',
      'Category group types: Unclassified',
      'Money in',
      'Capital left out',
      'Transfers left out',
    ]);
  });

  it('keeps Capital in when the query asks for it, directly or by its type', () => {
    const withCapital = drillFilterLine(query({ includeCapital: true }), CHOICES, 'Q1 2025');
    const byType = drillFilterLine(
      query({ filters: { categoryGroupTypes: ['capital'] } }),
      CHOICES,
      'Q1 2025',
    );

    expect(withCapital).toEqual(['Q1 2025', 'Transfers left out']);
    expect(byType).toEqual(['Q1 2025', 'Category group types: Capital', 'Transfers left out']);
  });

  it('says the days a fixed range leaves out after its period', () => {
    const both = query({
      dateRange: {
        kind: 'fixed',
        from: '2025-04-01',
        to: '2025-05-20',
        except: { from: '2025-04-21', to: '2025-04-30' },
      },
    });

    expect(drillFilterLine(both, CHOICES, '01.04.2025 to 20.05.2025', isoAsSwiss)[0]).toBe(
      '01.04.2025 to 20.05.2025, except 21.04.2025 to 30.04.2025',
    );
  });

  it('names a filter value it no longer knows as unknown', () => {
    expect(drillFilterLine(query({ filters: { payeeIds: ['gone'] } }), CHOICES, 'Q1 2025')[1]).toBe(
      'Payees: Unknown',
    );
  });
});

describe('leftOutForFx', () => {
  it('says what a figure leaves out and why: no FX rate yet to bring it into CHF', () => {
    expect(leftOutForFx(3, 'Transaction')).toBe(
      '3 Transactions left out: no FX rate yet to convert them to CHF.',
    );
  });

  it('speaks of one in the singular', () => {
    expect(leftOutForFx(1, 'Account')).toBe(
      '1 Account left out: no FX rate yet to convert it to CHF.',
    );
  });
});
