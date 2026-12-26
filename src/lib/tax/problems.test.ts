import { describe, expect, it } from 'vitest';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import type { ProblemAccount, TaxProblem } from '@/server/services/tax';
import { describeTaxProblem } from './problems';

const fmt = createFormatter({
  ...DEFAULT_DISPLAY_SETTINGS,
  dateFormat: 'dd.mm.yyyy',
  numberFormat: 'apostrophe',
});
const describeIt = (problem: TaxProblem) => describeTaxProblem(problem, fmt);

const main: ProblemAccount = { id: 'a1', name: 'Main', currency: 'CHF', isArchived: false };
const closed: ProblemAccount = { ...main, name: 'Closed', isArchived: true };

describe('describeTaxProblem', () => {
  it('links a Gap to the Account’s Import form', () => {
    expect(
      describeIt({ kind: 'gap', account: main, from: '2025-04-01', to: '2025-04-30' }),
    ).toEqual({
      text: 'Main has a Gap: no Import covers 01.04.2025 – 30.04.2025.',
      fix: { label: 'Import a file', href: '/accounts/a1?tab=manage#import-file' },
    });
  });

  it('writes a Gap of one day as that day', () => {
    expect(
      describeIt({ kind: 'gap', account: main, from: '2025-04-01', to: '2025-04-01' }).text,
    ).toBe('Main has a Gap: no Import covers 01.04.2025.');
  });

  it('links an archived Account to its Imports, as it has no Import form', () => {
    expect(describeIt({ kind: 'ends_early', account: closed, dataEnd: '2025-06-30' })).toEqual({
      text: 'Closed (archived) is not complete: its data ends 30.06.2025, before the end of the year.',
      fix: { label: 'See its Imports', href: '/accounts/a1?tab=manage#imports' },
    });
  });

  it.each([
    [
      { kind: 'ends_early', account: main, dataEnd: null },
      'Main has no data: its Imports cover no day.',
    ],
    [
      { kind: 'stale', account: main, dataEnd: null },
      'Main has no data: its Imports cover no day.',
    ],
    [
      { kind: 'stale', account: main, dataEnd: '2026-02-07' },
      'Main is Stale: its data ends 07.02.2026.',
    ],
    [{ kind: 'never_imported', account: main }, 'Main has no Import yet.'],
  ] satisfies [TaxProblem, string][])('says how far the data goes: %j', (problem, text) => {
    expect(describeIt(problem)).toEqual({
      text,
      fix: { label: 'Import a file', href: '/accounts/a1?tab=manage#import-file' },
    });
  });

  it.each([main, closed])('links an Account no Import covers to its Imports: %j', (account) => {
    const { text, fix } = describeIt({ kind: 'not_covered', account, dataStart: '2026-01-05' });
    expect(text).toMatch(
      /^(Main|Closed \(archived\)) has no Import for this Tax year: its data starts 05\.01\.2026\.$/,
    );
    expect(fix).toEqual({ label: 'See its Imports', href: '/accounts/a1?tab=manage#imports' });
  });

  it('links a Balance snapshot’s difference to its row in the Ledger', () => {
    expect(
      describeIt({
        kind: 'mismatch',
        account: main,
        date: '2025-06-30',
        differenceMinor: -30_00,
        source: 'snapshot',
        count: 1,
      }),
    ).toEqual({
      text: 'Main does not match its Statement balance: on 30.06.2025 its balance is CHF 30.00 lower.',
      fix: {
        label: 'See the Ledger',
        href: '/accounts/a1?period=all-time&tile=ledger#snapshot-2025-06-30',
      },
    });
  });

  it('says how many Statement balances differ, and links an Import’s to the Ledger', () => {
    const { text, fix } = describeIt({
      kind: 'mismatch',
      account: main,
      date: '2025-12-31',
      differenceMinor: 5_00,
      source: 'import',
      count: 3,
    });
    expect(text).toBe(
      'Main does not match 3 Statement balances: on 31.12.2025, the latest, its balance is CHF 5.00 higher.',
    );
    expect(fix.href).toBe('/accounts/a1?period=all-time&tile=ledger');
  });

  it('links Unclassified Transactions to the list of them over the same days', () => {
    const problem = { kind: 'unclassified', from: '2025-01-01', to: '2025-12-31' } as const;
    expect(describeIt({ ...problem, count: 2 })).toEqual({
      text: '2 Transactions are Unclassified.',
      fix: {
        label: 'Classify them',
        href: '/transactions?from=2025-01-01&to=2025-12-31&unclassified=true',
      },
    });
    expect(describeIt({ ...problem, count: 1 })).toMatchObject({
      text: '1 Transaction is Unclassified.',
      fix: { label: 'Classify it' },
    });
  });

  it('says which Tax FX rate is missing, what is used instead, and links to where it is entered', () => {
    const problem = { kind: 'missing_tax_fx_rate', year: 2025, currency: 'EUR' } as const;
    expect(describeIt({ ...problem, missing: ['average', 'yearEnd'] })).toEqual({
      text: 'EUR has no average rate and no 31 December rate: the app’s FX rate of each amount’s own date is used instead.',
      fix: { label: 'Enter the rates', href: '/tax?year=2025#tax-fx-rates' },
    });
    expect(describeIt({ ...problem, missing: ['average'] })).toMatchObject({
      text: expect.stringMatching(/^EUR has no average rate: /),
      fix: { label: 'Enter the rate' },
    });
    expect(describeIt({ ...problem, missing: ['yearEnd'] })).toMatchObject({
      text: expect.stringMatching(/^EUR has no 31 December rate: /),
    });
  });
});
