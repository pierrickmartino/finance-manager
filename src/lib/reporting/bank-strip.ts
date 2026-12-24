import type { ChartSource } from './chart-data';

/**
 * Analytics' Account balances by Bank (docs/design-system/charts.md, "Account balances and Recent transactions"): every Bank in one
 * stacked bar, largest first, each with its balance, logo and Account count, then the total. Life
 * policies stand among the Banks of their side (ADR-0048).
 */

/** What Account balances by Bank shows of a Bank besides its balance. */
export interface RowBank {
  /** Its logo's address (`logoUrl`); null with no website, and its monogram stands in. */
  logoUrl: string | null;
  /** The Accounts counted under it. */
  accountCount: number;
}

/** A Bank as Account balances by Bank lists it: its balance, share, logo and Account count. */
export interface BankStripItem extends RowBank {
  key: string;
  name: string;
  /** CHF minor units; null when none of its Accounts has an FX rate. */
  value: number | null;
  /** Its part of the whole strip, by magnitude. */
  share: number;
  href: string;
}

/** A Life policy as the Account balances Card lists it among the Banks: no Bank, no Account. */
export interface LifePolicyStripItem {
  key: string;
  name: string;
  /** Its surrender value in CHF minor units, above zero. */
  value: number;
  /** Its part of the whole strip, by magnitude. */
  share: number;
  /** Its own page. */
  href: string;
  isLifePolicy: true;
}

/** A Life policy to list among the Banks. */
export type LifePolicyStripInput = Pick<LifePolicyStripItem, 'key' | 'name' | 'value' | 'href'>;

/**
 * Account balances by Bank: every Bank, and every Life policy counted with them, in one stacked
 * bar, then each with its amount, and the total.
 */
export interface BankStripMark {
  type: 'bankStrip';
  /** Largest first, by magnitude. */
  items: (BankStripItem | LifePolicyStripItem)[];
  total: number | null;
  totalHref: string;
  /** The Accounts counted under every Bank. */
  accountCount: number;
}

/** The sum of the known amounts; null when neither is known. */
export function addKnown(a: number | null, b: number | null): number | null {
  return a === null && b === null ? null : (a ?? 0) + (b ?? 0);
}

/**
 * Account balances by Bank as a strip: every Bank and Life policy, largest first, nothing folded
 * away.
 */
export function bankStripMark(
  data: ChartSource,
  rowBanks: readonly RowBank[],
  lifePolicies: readonly LifePolicyStripInput[] = [],
): BankStripMark {
  const magnitude = (r: number) => Math.abs(data.rowTotals[r] ?? 0);
  const lifePoliciesMinor =
    lifePolicies.length === 0 ? null : lifePolicies.reduce((sum, { value }) => sum + value, 0);
  const whole = data.rows.reduce((sum, _, r) => sum + magnitude(r), lifePoliciesMinor ?? 0);
  const banks = data.rows.map((row, r): BankStripItem => ({
    key: row.key ?? row.label,
    name: row.label,
    value: data.rowTotals[r] ?? null,
    share: whole === 0 ? 0 : magnitude(r) / whole,
    href: data.hrefs.rowTotals[r]!,
    logoUrl: rowBanks[r]?.logoUrl ?? null,
    accountCount: rowBanks[r]?.accountCount ?? 0,
  }));
  const policies = lifePolicies.map((policy): LifePolicyStripItem => ({
    ...policy,
    share: policy.value / whole,
    isLifePolicy: true,
  }));
  return {
    type: 'bankStrip',
    items: [...banks, ...policies].toSorted((a, b) => b.share - a.share),
    total: addKnown(data.total, lifePoliciesMinor),
    totalHref: data.hrefs.total,
    accountCount: banks.reduce((sum, item) => sum + item.accountCount, 0),
  };
}

/** A Real Estate as the Account balances Card lists it: its value today, share and page. */
export interface RealEstateStripItem {
  key: string;
  name: string;
  /** CHF minor units, above zero. */
  value: number;
  /** Its part of every listed Real Estate's value. */
  share: number;
  href: string;
}

/**
 * The Account balances Card's Real Estate (ADR-0045): each Real Estate worth more than zero today
 * in one stacked bar, largest first, then the total. No Bank, logo or Account count: it isn't an
 * Account.
 */
export interface RealEstateStripMark {
  type: 'realEstateStrip';
  /** Largest first. */
  items: RealEstateStripItem[];
  /** CHF minor units; null when none is listed. */
  total: number | null;
  totalHref: string;
}

/** The Real Estate strip: largest first, ties kept in the given order; none worth zero. */
export function realEstateStripMark(
  values: readonly { id: string; name: string; valueMinor: number }[],
  href: (id: string) => string,
  totalHref: string,
): RealEstateStripMark {
  const listed = values.filter((item) => item.valueMinor > 0);
  const whole = listed.reduce((sum, item) => sum + item.valueMinor, 0);
  const items = listed
    .map((item) => ({
      key: item.id,
      name: item.name,
      value: item.valueMinor,
      share: whole === 0 ? 0 : item.valueMinor / whole,
      href: href(item.id),
    }))
    .toSorted((a, b) => b.value - a.value);
  return { type: 'realEstateStrip', items, total: items.length === 0 ? null : whole, totalHref };
}
