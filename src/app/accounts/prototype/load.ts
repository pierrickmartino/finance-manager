/** PROTOTYPE: throwaway, see README.md. Reads three years of month-end balances. */
import 'server-only';
import { ACCOUNT_KIND_LABELS, type AccountKind } from '@/lib/accounts/kinds';
import { accountHref } from '@/lib/accounts/links';
import { lifePolicyPath } from '@/lib/pension/links';
import { realEstateHref } from '@/lib/real-estate/links';
import { logoUrl } from '@/lib/website';
import { nativeBalancesAt, type AccountBalance } from '@/server/services/accounts/balances';
import type { Bank } from '@/server/services/banks';
import type { ServiceContext } from '@/server/services/context';
import { loadRateTable } from '@/server/services/fx';
import { listLifePolicies } from '@/server/services/pension';
import { listRealEstate } from '@/server/services/real-estate';
import type { Line, Part, PrototypeData } from './types';
import { isFoldedArchived, totalLabel } from '../view';

const MONTHS = 36;

function monthEnds(end: string): string[] {
  const [year, month] = end.split('-').map(Number) as [number, number];
  const ends = Array.from({ length: MONTHS }, (_, i) =>
    new Date(Date.UTC(year, month - 1 - (MONTHS - 1 - i), 0)).toISOString().slice(0, 10),
  );
  return [...ends, end];
}

function partOf(kind: AccountKind, latestMinor: number): Part {
  if (kind === 'loan') return 'loans';
  if (kind === '3a') return 'locked';
  return latestMinor < 0 ? 'cards' : 'liquid';
}

interface LoadInput {
  balances: readonly AccountBalance[];
  banks: readonly Bank[];
  mismatched: ReadonlySet<string>;
  date: string;
  /** Narrowed to one kind, Real Estate and Life policies are left out, as on the page. */
  kind: AccountKind | null;
}

export async function loadPrototype(ctx: ServiceContext, input: LoadInput): Promise<PrototypeData> {
  const { balances, banks, mismatched, date, kind } = input;
  const dates = monthEnds(date);
  const accounts = balances.filter((row) => !isFoldedArchived(row)).map((row) => row.account);
  const websites = new Map(banks.map((bank) => [bank.id, bank.website]));
  const [natives, rates, estates, policies] = await Promise.all([
    nativeBalancesAt(
      ctx.db,
      accounts.flatMap((account) => dates.map((on) => ({ account, date: on }))),
    ),
    loadRateTable(ctx, { from: dates[0]!, to: date }),
    Promise.all(kind ? [] : dates.map((on) => listRealEstate(ctx, { date: on }))),
    Promise.all(kind ? [] : dates.map((on) => listLifePolicies(ctx, { date: on }))),
  ]);

  const accountLines = accounts.map((account, a): Line => {
    const native = dates.map((on, d) =>
      account.openingDate && account.openingDate > on ? null : natives[a * dates.length + d]!,
    );
    return {
      id: account.id,
      name: account.name,
      group: account.bankName,
      logoUrl: logoUrl(websites.get(account.bankId) ?? null),
      kind: ACCOUNT_KIND_LABELS[account.kind],
      part: partOf(account.kind, native.at(-1) ?? 0),
      currency: account.currency,
      iban: account.iban,
      href: accountHref(account.id),
      hasMismatch: mismatched.has(account.id),
      native,
      chf: native.map((minor, d) => {
        if (minor === null || minor === 0) return minor;
        return rates.toChf(minor, account.currency, dates[d]!)?.amountMinor ?? null;
      }),
    };
  });

  const valued = (
    item: { id: string; name: string },
    rest: Pick<Line, 'group' | 'kind' | 'part' | 'href'>,
    values: (number | null)[],
  ): Line => ({
    ...item,
    ...rest,
    logoUrl: null,
    currency: 'CHF',
    iban: null,
    hasMismatch: false,
    native: values,
    chf: values,
  });
  const estateLines = (estates.at(-1) ?? [])
    .filter((item) => !item.isSold)
    .map(({ id, name }) =>
      valued(
        { id, name },
        {
          group: 'Real Estate',
          kind: 'Real Estate',
          part: 'realEstate',
          href: realEstateHref(id, ''),
        },
        estates.map((on) => on.find((other) => other.id === id)?.valueMinor || null),
      ),
    );
  const policyLines = (policies.at(-1) ?? [])
    .filter((item) => !item.isClosed)
    .map(({ id, name, isTiedTo3a }) =>
      valued(
        { id, name },
        {
          group: 'Life policies',
          kind: 'Life policy',
          part: isTiedTo3a ? 'locked' : 'liquid',
          href: lifePolicyPath(id),
        },
        policies.map((on) => on.find((other) => other.id === id)?.valueMinor || null),
      ),
    );
  return {
    label: totalLabel(kind),
    dates,
    lines: [...accountLines, ...estateLines, ...policyLines],
  };
}
