import { type DateWriter, periodDates } from '@/lib/analytics/period';
import { BASE_CURRENCY } from '@/lib/currency';
import type {
  ConfidenceReason,
  DataConfidence,
  HealthLink,
  HoldingKind,
} from '@/lib/financial-health/indicator';
import { lifePolicyPath } from '@/lib/pension/links';
import { realEstatePath } from '@/lib/real-estate/links';
import type { BalanceSide, HeldAccount, HeldBalances } from '../analytics/account-balances';
import { isOldValue } from '../attention/pension';
import type { CompletenessEntry } from '../completeness';
import type { ServiceContext } from '../context';
import { getRateStatus } from '../fx';
import { holdingReason, partialFor } from './confidence';
import { accountReasons, FX_RATES_LINK } from './flow-confidence';
import type { Naming } from './naming';
import { BALANCE_CONFIDENCE } from './thresholds';

/**
 * Data confidence (GLOSSARY) of an indicator read from today's balances: what is missing or in
 * doubt in the balances and values it adds up, and in no other. A Gap counts only when the balance
 * doesn't add up either. Unclassified money never does: a balance holds it all the same.
 */

/** A side of the Account balances Card, its Real Estate included. */
export type HeldSide = BalanceSide | 'realEstate';

/** Every side: what Net worth adds up. */
export const NET_WORTH_SIDES: readonly HeldSide[] = [
  'liquidAssets',
  'locked',
  'realEstate',
  'debt',
];

/** What an indicator reads of its sides, when not everything on them. */
export interface BalancePart {
  /** Which Accounts it reads; all of them without one. */
  readsAccount?: (held: HeldAccount) => boolean;
  /** Whether it reads the values entered by hand; it does unless told otherwise. */
  readsValues?: boolean;
  /** Whether it needs the balances in CHF; it does unless told otherwise. */
  convertsToChf?: boolean;
}

/** Data confidence over the sides of the Account balances Card an indicator reads. */
export type BalanceConfidence = (
  sides: readonly HeldSide[],
  part?: BalancePart,
) => Promise<DataConfidence>;

/** What it is read from, each loaded once for the whole page. */
interface BalanceSources {
  today: string;
  held: Promise<HeldBalances>;
  completeness: Promise<readonly CompletenessEntry[]>;
  naming: Naming;
  writeDate?: DateWriter;
}

/** The entry without its Gaps when its balance adds up over them. */
function balanceProblems(entry: CompletenessEntry): CompletenessEntry {
  if (entry.problems.some(({ kind }) => kind === 'mismatch')) return entry;
  return { ...entry, problems: entry.problems.filter(({ kind }) => kind !== 'gap') };
}

/** Whether an Account is in another Currency than CHF, which FX rates move. */
export const isForeign = ({ account }: HeldAccount): boolean => account.currency !== BASE_CURRENCY;

/** Accounts whose balance needs an FX rate: an empty one is zero at any rate. */
const needsRate = (held: HeldAccount): boolean => isForeign(held) && held.balanceMinor !== 0;

function fxReasons(
  accounts: readonly HeldAccount[],
  staleReason: string | null,
  naming: Naming,
): ConfidenceReason[] {
  const foreign = accounts.filter(needsRate);
  const stale: ConfidenceReason[] =
    foreign.length > 0 && staleReason !== null
      ? [
          {
            text: `The FX rates are Stale. ${staleReason}.`,
            about: {
              kind: 'FX rates',
              id: 'stale',
              name: 'The FX rates',
              problem: `are Stale. ${staleReason}`,
            },
            link: FX_RATES_LINK,
          },
        ]
      : [];
  const missing = foreign
    .filter(({ chf }) => chf === null)
    .map(({ account: { id, name } }) =>
      holdingReason(
        naming,
        { kind: 'Account', id, name },
        { problem: 'has no FX rate and is not counted', link: FX_RATES_LINK },
      ),
    );
  return [...stale, ...missing];
}

/** A value entered by hand, with where its next one is entered. */
interface EnteredValue {
  kind: HoldingKind;
  id: string;
  name: string;
  valueDate: string | null;
  valueMinor: number;
  link: HealthLink;
}

/** A reason for each value too old to stand today (`isOldValue`); reads nothing, writes nothing. */
export function oldValueReasons(
  values: readonly EnteredValue[],
  { today, naming, writeDate }: { today: string; naming: Naming; writeDate?: DateWriter },
): ConfidenceReason[] {
  return values.flatMap((value) => {
    const { valueDate, link } = value;
    if (valueDate === null || !isOldValue(value, today)) return [];
    const valued = periodDates({ from: valueDate, to: valueDate }, writeDate);
    return [
      holdingReason(naming, value, {
        problem: `was last valued ${valued}, more than ${BALANCE_CONFIDENCE.maxValueMonths} months ago`,
        link,
      }),
    ];
  });
}

/** The Life policies and Real Estate an indicator reads of its sides. */
function enteredValues(
  { lifePolicies, realEstate }: HeldBalances,
  sides: readonly HeldSide[],
  { readsValues = true }: BalancePart,
): EnteredValue[] {
  if (!readsValues) return [];
  return [
    ...lifePolicies
      .filter(({ side }) => sides.includes(side))
      .map((policy) => ({
        ...policy,
        kind: 'Life policy' as const,
        link: { label: 'Update its value', href: lifePolicyPath(policy.id) },
      })),
    ...realEstate
      .filter(() => sides.includes('realEstate'))
      .map((valued) => ({
        ...valued,
        kind: 'Real Estate' as const,
        link: { label: 'Add a Valuation', href: realEstatePath(valued.id) },
      })),
  ];
}

/** The reader of Data confidence for every balance indicator of one reading. */
export function balanceConfidence(ctx: ServiceContext, sources: BalanceSources): BalanceConfidence {
  const loaded = Promise.all([sources.held, sources.completeness, getRateStatus(ctx)]);
  return async (sides, part = {}) => {
    const [held, entries, { staleReason }] = await loaded;
    const accounts = held.accounts.filter(
      (account) => sides.includes(account.side) && (part.readsAccount?.(account) ?? true),
    );
    const ids = new Set(accounts.map(({ account }) => account.id));
    return partialFor([
      ...entries
        .filter(({ account }) => ids.has(account.id))
        .flatMap((entry) => accountReasons(balanceProblems(entry), null, sources)),
      ...(part.convertsToChf === false ? [] : fxReasons(accounts, staleReason, sources.naming)),
      ...oldValueReasons(enteredValues(held, sides, part), sources),
    ]);
  };
}
