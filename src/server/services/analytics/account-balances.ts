import type { AccountKind } from '@/lib/accounts/kinds';
import { logoUrl } from '@/lib/website';
import type { AccountBalancesCard } from '@/lib/analytics/cards';
import {
  addKnown,
  bankStripMark,
  realEstateStripMark,
  type BankStripMark,
  type RowBank,
} from '@/lib/reporting/bank-strip';
import { BANK_BALANCE_LINKS, toChartSource } from '@/lib/reporting/pivot-source';
import { lifePolicyPath, PENSION_PATH } from '@/lib/pension/links';
import { REAL_ESTATE_SECTION_HREF, realEstatePath } from '@/lib/real-estate/links';
import { listAccountBalances, type AccountBalance } from '../accounts/balances';
import { listBanks, type Bank } from '../banks';
import { listLifePolicies, totalPensionAssets, type ValuedLifePolicy } from '../pension';
import { listRealEstate, type RealEstateValue } from '../real-estate';
import type { ServiceContext } from '../context';
import { BASE_CURRENCY } from '../fx/constants';
import { BALANCE_COLUMN, isShown } from '../reporting/balances';
import type { ReportTable } from '../reporting/engine';
import { reportQueryInput, type ReportQuery } from '../reporting/query';

/**
 * Analytics' Account balances in CHF, drawn as three strips of Banks, Liquid assets, Locked (the
 * 3a Accounts, ADR-0048) and Debt (the loan Accounts): each Bank's Accounts' balances today on
 * that side, converted to the Base currency at today's FX rate (an archived Account only while it
 * still holds money), with the Bank's logo and how many Accounts it holds there, each opening its
 * Bank. A Bank stands on every side it holds an Account of. Among the Banks, each Life policy worth
 * more than zero today, opening its page: under Locked when tied to 3a, else under Liquid assets
 * (ADR-0048). Between Locked and Debt, each Real Estate worth more than zero today, opening its page
 * (ADR-0045). Each strip's total is its subtotal, and Net worth adds the four. The Pension assets
 * never enter it: they make the second figure, Net worth including pension, null when none is worth
 * more than zero. It doesn't depend on the Period. Its `unconvertedCount` counts Accounts left out
 * of the totals for want of an FX rate.
 */

export const ACCOUNT_BALANCES = `Account balances in ${BASE_CURRENCY}`;

/** One row per Account and no time axis: the balances at the end of `date`. */
const balancesQuery = (date: string): ReportQuery =>
  reportQueryInput.parse({
    dateRange: { kind: 'fixed', from: date, to: date },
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
    query: { ...balancesQuery(date), measure: 'sum' },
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

/** Where an Account counts on the Card, by its kind (GLOSSARY: Liquid assets, Locked, Debt). */
export type BalanceSide = 'liquidAssets' | 'locked' | 'debt';

const SIDE_BY_KIND: Record<AccountKind, BalanceSide> = {
  current: 'liquidAssets',
  savings: 'liquidAssets',
  credit_card: 'liquidAssets',
  '3a': 'locked',
  loan: 'debt',
};

/** Where a Life policy counts on the Card (GLOSSARY: Liquid assets, Locked). */
const sideOfLifePolicy = ({ isTiedTo3a }: ValuedLifePolicy): BalanceSide =>
  isTiedTo3a ? 'locked' : 'liquidAssets';

/** One side's strip: its Banks and Life policies, largest first, its total the side's subtotal. */
function sideStrip(
  banks: readonly Bank[],
  balances: readonly AccountBalance[],
  lifePolicies: readonly ValuedLifePolicy[],
  date: string,
): BankStripMark {
  const groups = groupByBank(banks, balances);
  const rowBanks: RowBank[] = groups.map(({ bank, balances: held }) => ({
    logoUrl: logoUrl(bank.website),
    accountCount: held.length,
  }));
  return bankStripMark(
    toChartSource(bankTable(groups, date), BANK_BALANCE_LINKS),
    rowBanks,
    lifePolicies.map(({ id, name, valueMinor }) => ({
      key: id,
      name,
      value: valueMinor,
      href: lifePolicyPath(id),
    })),
  );
}

/** An Account the Card shows, with its balance and the side it counts on. */
export type HeldAccount = AccountBalance & { side: BalanceSide };

/** A Life policy the Card shows, with its value and the side it counts on. */
export type HeldLifePolicy = ValuedLifePolicy & { side: BalanceSide };

/** Everything the Card counts on a date, one by one, before it is drawn. */
export interface HeldBalances {
  banks: readonly Bank[];
  accounts: readonly HeldAccount[];
  /** Those worth more than zero. */
  lifePolicies: readonly HeldLifePolicy[];
  realEstate: readonly RealEstateValue[];
  pensionAssetsMinor: number;
}

/** What the Card counts, for whoever reads the same balances one by one (Financial health). */
export async function loadHeldBalances(ctx: ServiceContext, today: string): Promise<HeldBalances> {
  const [banks, balances, realEstate, lifePolicies, pensionAssetsMinor] = await Promise.all([
    listBanks(ctx),
    listAccountBalances(ctx, { date: today }),
    listRealEstate(ctx, { date: today }),
    listLifePolicies(ctx, { date: today }),
    totalPensionAssets(ctx, { date: today }),
  ]);
  return {
    banks,
    accounts: balances
      .filter(isShown)
      .map((balance) => ({ ...balance, side: SIDE_BY_KIND[balance.account.kind] })),
    lifePolicies: lifePolicies
      .filter(({ valueMinor }) => valueMinor > 0)
      .map((policy) => ({ ...policy, side: sideOfLifePolicy(policy) })),
    realEstate,
    pensionAssetsMinor,
  };
}

/** The Card on `today`, over the balances already `held` when the caller reads them too. */
export async function accountBalances(
  ctx: ServiceContext,
  today: string,
  held: Promise<HeldBalances> = loadHeldBalances(ctx, today),
): Promise<AccountBalancesCard> {
  const {
    banks,
    accounts: shown,
    lifePolicies,
    realEstate: realEstateValues,
    pensionAssetsMinor,
  } = await held;
  const strip = (side: BalanceSide): BankStripMark =>
    sideStrip(
      banks,
      shown.filter((balance) => balance.side === side),
      lifePolicies.filter((policy) => policy.side === side),
      today,
    );
  const liquidAssets = strip('liquidAssets');
  const locked = strip('locked');
  const debt = strip('debt');
  const realEstate = realEstateStripMark(
    realEstateValues,
    realEstatePath,
    REAL_ESTATE_SECTION_HREF,
  );
  const counted = groupByBank(banks, shown).flatMap((group) => group.balances);
  const isCounting = counted.length + lifePolicies.length + realEstate.items.length > 0;
  // Pension assets alone stand beside a Net worth of zero, not an unknown one.
  const netWorthMinor =
    !isCounting && pensionAssetsMinor > 0
      ? 0
      : [liquidAssets, locked, realEstate, debt].map(({ total }) => total).reduce(addKnown, null);
  return {
    id: 'account-balances',
    name: ACCOUNT_BALANCES,
    isEmpty: !isCounting && pensionAssetsMinor === 0,
    unconvertedCount: counted.filter((balance) => balance.chf === null).length,
    liquidAssets,
    locked,
    debt,
    realEstate,
    net: {
      total: netWorthMinor,
      href: liquidAssets.totalHref,
      accountCount: counted.length,
      realEstateCount: realEstate.items.length,
      lifePolicyCount: lifePolicies.length,
    },
    pension:
      pensionAssetsMinor > 0
        ? {
            assetsMinor: pensionAssetsMinor,
            netWorthIncludingPensionMinor: (netWorthMinor ?? 0) + pensionAssetsMinor,
            href: PENSION_PATH,
          }
        : null,
  };
}
