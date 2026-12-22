import { z } from 'zod';
import { listAccountBalances, type AccountBalance } from '../accounts/balances';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { listHolders, type Holder } from './holders';
import { listLifePolicies, type ValuedLifePolicy } from './life-policies';
import { listPensionAssets, type ValuedPensionAsset } from './pension-assets';

/** A 3a Account on the Pension page, with its balance on the date. */
export interface PensionAccount {
  id: string;
  name: string;
  bankName: string;
  currency: string;
  /** Minor units of the Account's Currency. */
  balanceMinor: number;
  /** The balance in CHF minor units; null when the date has no FX rate for its Currency. */
  valueMinor: number | null;
}

/** 3a Accounts and what they come to: one Holder's, or those naming none. */
export interface PensionGroup {
  accounts: PensionAccount[];
  /** The sum in CHF minor units, without what has no FX rate. */
  totalMinor: number;
  /** Something is left out of the total for want of an FX rate. */
  isPartial: boolean;
}

/** What one Holder has: the total counts the Pension assets and Life policies too. */
export interface HolderPension extends Holder, PensionGroup {
  /** By name, closed ones included. */
  pensionAssets: ValuedPensionAsset[];
  /** By name, closed ones included. */
  lifePolicies: ValuedLifePolicy[];
}

export interface PensionSummary {
  date: string;
  /** Every Holder by name, one with nothing included. */
  holders: HolderPension[];
  /** The 3a Accounts naming no Holder; null when each names one. */
  withoutHolder: PensionGroup | null;
}

const summaryInput = z.object({
  date: z.iso.date({ error: 'Date must be a date (YYYY-MM-DD)' }),
});

export type PensionSummaryInput = z.input<typeof summaryInput>;

/** An archived Account counts while it still holds money, as in Net worth. */
const isListed = ({ account, balanceMinor }: AccountBalance): boolean =>
  account.kind === '3a' && (account.archivedAt === null || balanceMinor !== 0);

function toPensionAccount({ account, balanceMinor, chf }: AccountBalance): PensionAccount {
  return {
    id: account.id,
    name: account.name,
    bankName: account.bankName,
    currency: account.currency,
    balanceMinor,
    // Nothing is worth nothing in any Currency: no FX rate needed.
    valueMinor: chf?.amountMinor ?? (balanceMinor === 0 ? 0 : null),
  };
}

function groupOf(balances: readonly AccountBalance[]): PensionGroup {
  const accounts = balances.map(toPensionAccount);
  return {
    accounts,
    totalMinor: accounts.reduce((sum, { valueMinor }) => sum + (valueMinor ?? 0), 0),
    isPartial: accounts.some(({ valueMinor }) => valueMinor === null),
  };
}

function holderPension(
  holder: Holder,
  balances: readonly AccountBalance[],
  pensionAssets: ValuedPensionAsset[],
  lifePolicies: ValuedLifePolicy[],
): HolderPension {
  const group = groupOf(balances);
  const valuedMinor = [...pensionAssets, ...lifePolicies].reduce(
    (sum, { valueMinor }) => sum + valueMinor,
    0,
  );
  return {
    ...holder,
    ...group,
    pensionAssets,
    lifePolicies,
    totalMinor: group.totalMinor + valuedMinor,
  };
}

/**
 * The Pension page (ADR-0048): each Holder's 3a Accounts, Pension assets and Life policies on the
 * date, with their total.
 */
export async function getPensionSummary(
  ctx: ServiceContext,
  input: PensionSummaryInput,
): Promise<PensionSummary> {
  const { date } = parseInput(summaryInput, input);
  const [holders, balances, pensionAssets, lifePolicies] = await Promise.all([
    listHolders(ctx),
    listAccountBalances(ctx, { date }),
    listPensionAssets(ctx, { date }),
    listLifePolicies(ctx, { date }),
  ]);
  const listed = balances.filter(isListed);
  const heldBy = (holderId: string | null) =>
    listed.filter(({ account }) => account.holderId === holderId);
  const unheld = heldBy(null);
  return {
    date,
    holders: holders.map((holder) =>
      holderPension(
        holder,
        heldBy(holder.id),
        pensionAssets.filter(({ holderId }) => holderId === holder.id),
        lifePolicies.filter(({ holderId }) => holderId === holder.id),
      ),
    ),
    withoutHolder: unheld.length > 0 ? groupOf(unheld) : null,
  };
}
