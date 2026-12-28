import { type DateWriter, periodDates } from '@/lib/analytics/period';
import { BASE_CURRENCY } from '@/lib/currency';
import type { ConfidenceReason, DataConfidence } from '@/lib/financial-health/indicator';
import { lifePolicyPath } from '@/lib/pension/links';
import type {
  BalanceSide,
  HeldAccount,
  HeldBalances,
  HeldLifePolicy,
} from '../analytics/account-balances';
import { CURRENT_VALUE_MONTHS, isOldValue } from '../attention/pension';
import type { CompletenessEntry } from '../completeness';
import type { ServiceContext } from '../context';
import { getRateStatus } from '../fx';
import { partialFor } from './confidence';
import { accountReasons, FX_RATES_LINK } from './flow-confidence';

/**
 * Data confidence (GLOSSARY) of an indicator read from today's balances: what is missing or in
 * doubt in the balances and values it adds up, and in no other. A Gap counts only when the balance
 * doesn't add up either. Unclassified money never does: a balance holds it all the same.
 */

/** Data confidence over the sides of the Account balances Card an indicator reads. */
export type BalanceConfidence = (sides: readonly BalanceSide[]) => Promise<DataConfidence>;

/** What it is read from, each loaded once for the whole page. */
interface BalanceSources {
  today: string;
  held: Promise<HeldBalances>;
  completeness: Promise<readonly CompletenessEntry[]>;
  writeDate?: DateWriter;
}

/** The entry without its Gaps when its balance adds up over them. */
function balanceProblems(entry: CompletenessEntry): CompletenessEntry {
  if (entry.problems.some(({ kind }) => kind === 'mismatch')) return entry;
  return { ...entry, problems: entry.problems.filter(({ kind }) => kind !== 'gap') };
}

/** Accounts whose balance needs an FX rate: an empty one is zero at any rate. */
const needsRate = ({ account, balanceMinor }: HeldAccount): boolean =>
  account.currency !== BASE_CURRENCY && balanceMinor !== 0;

function fxReasons(accounts: readonly HeldAccount[], staleReason: string | null) {
  const foreign = accounts.filter(needsRate);
  const stale: ConfidenceReason[] =
    foreign.length > 0 && staleReason !== null
      ? [{ text: `The FX rates are Stale. ${staleReason}.`, link: FX_RATES_LINK }]
      : [];
  const missing = foreign
    .filter(({ chf }) => chf === null)
    .map(({ account }): ConfidenceReason => ({
      text: `${account.name} has no FX rate and is not counted.`,
      link: FX_RATES_LINK,
    }));
  return [...stale, ...missing];
}

function oldValueReasons(
  lifePolicies: readonly HeldLifePolicy[],
  { today, writeDate }: BalanceSources,
): ConfidenceReason[] {
  return lifePolicies.flatMap((policy) => {
    const { id, name, valueDate } = policy;
    if (valueDate === null || !isOldValue(policy, today)) return [];
    const valued = periodDates({ from: valueDate, to: valueDate }, writeDate);
    return [
      {
        text: `${name} was last valued ${valued}, more than ${CURRENT_VALUE_MONTHS} months ago.`,
        link: { label: 'Update its value', href: lifePolicyPath(id) },
      },
    ];
  });
}

/** The reader of Data confidence for every balance indicator of one reading. */
export function balanceConfidence(ctx: ServiceContext, sources: BalanceSources): BalanceConfidence {
  const loaded = Promise.all([sources.held, sources.completeness, getRateStatus(ctx)]);
  return async (sides) => {
    const [held, entries, { staleReason }] = await loaded;
    const accounts = held.accounts.filter(({ side }) => sides.includes(side));
    const ids = new Set(accounts.map(({ account }) => account.id));
    return partialFor([
      ...entries
        .filter(({ account }) => ids.has(account.id))
        .flatMap((entry) => accountReasons(balanceProblems(entry), null, sources.writeDate)),
      ...fxReasons(accounts, staleReason),
      ...oldValueReasons(
        held.lifePolicies.filter(({ side }) => sides.includes(side)),
        sources,
      ),
    ]);
  };
}
