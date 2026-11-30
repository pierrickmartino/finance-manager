import { bankLogoUrl } from '@/lib/banks/website';
import type { RowBank } from '@/lib/reporting/chart-data';
import { BANK_BALANCE_LINKS, toChartSource } from '@/lib/reporting/pivot-source';
import { listAccountBalances, type AccountBalance } from '../accounts/balances';
import { listBanks, type Bank } from '../banks';
import type { ServiceContext } from '../context';
import { BALANCE_COLUMN, isShown } from '../reporting/balances';
import type { ReportTable } from '../reporting/engine';
import { reportQueryInput, type ReportQuery } from '../reporting/query';
import { analyticsCard, type AnalyticsCard } from './figures';

/**
 * Analytics' Account balances in CHF, drawn as a balances Card grouped by Bank: each Bank's
 * Accounts' balances today, converted to the Base currency at today's FX rate (an archived
 * Account only while it still holds money), with the Bank's logo and how many Accounts it
 * holds, each opening its Bank. It doesn't depend on the Period. Its `unconvertedCount` counts
 * Accounts left out of the totals for want of an FX rate.
 */

export const ACCOUNT_BALANCES = 'Account balances in CHF';

/** One row per Account and no time axis: the balances on a day (the date range goes unused). */
const BALANCES_QUERY: ReportQuery = reportQueryInput.parse({
  dateRange: { kind: 'last', count: 1, unit: 'month' },
  rows: 'account',
  columns: null,
});

/** A Bank with the Accounts shown under it. */
interface BankGroup {
  bank: Bank;
  balances: AccountBalance[];
}

/** The Banks holding a shown Account, in the Banks' order, each with those Accounts. */
function groupByBank(banks: readonly Bank[], balances: readonly AccountBalance[]): BankGroup[] {
  return banks
    .map((bank) => ({
      bank,
      balances: balances.filter((balance) => balance.account.bankId === bank.id),
    }))
    .filter((group) => group.balances.length > 0);
}

/** The CHF sum of the converted balances; null when none could be converted. */
function convertedSum(balances: readonly AccountBalance[]): number | null {
  const converted = balances.flatMap((balance) => (balance.chf ? [balance.chf.amountMinor] : []));
  return converted.length === 0 ? null : converted.reduce((sum, value) => sum + value, 0);
}

/** The balances table by Bank (key = Bank id), shaped like a report query's result. */
function bankTable(groups: readonly BankGroup[], date: string): ReportTable {
  const values = groups.map((group) => convertedSum(group.balances));
  const all = groups.flatMap((group) => group.balances);
  const total = convertedSum(all);
  return {
    query: { ...BALANCES_QUERY, measure: 'sum' },
    range: { from: date, to: date },
    partialPeriod: null,
    rows: groups.map(({ bank }) => ({ key: bank.id, label: bank.name, isPartial: false })),
    columns: [BALANCE_COLUMN],
    cells: values.map((value) => [value]),
    rowTotals: values,
    columnTotals: [total],
    total,
    unconvertedCount: all.filter((balance) => balance.chf === null).length,
  };
}

export async function accountBalances(ctx: ServiceContext, today: string): Promise<AnalyticsCard> {
  const [banks, balances] = await Promise.all([
    listBanks(ctx),
    listAccountBalances(ctx, { date: today }),
  ]);
  const groups = groupByBank(banks, balances.filter(isShown));
  const report = bankTable(groups, today);
  const rowBanks: RowBank[] = groups.map(({ bank, balances: held }) => ({
    logoUrl: bankLogoUrl(bank.website),
    accountCount: held.length,
  }));
  return analyticsCard({
    id: 'account-balances',
    name: ACCOUNT_BALANCES,
    source: 'account_balances',
    visualisation: 'table',
    rows: 'account',
    data: { ...toChartSource(report, BANK_BALANCE_LINKS), rowBanks },
    status: { isEmpty: report.rows.length === 0, unconvertedCount: report.unconvertedCount },
  });
}
