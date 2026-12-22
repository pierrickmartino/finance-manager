/*
 * PROTOTYPE, throwaway. Question: what should /rules look like, with more expressive motion?
 *
 * Three variants of the Rules page, switchable via `?variant=`, on the existing `/rules` route
 * (development only; without the parameter the page is unchanged):
 *   A  Run order:  one sortable list. Leads with which Rule decides; dragging shows the effect.
 *   B  Test bench: one Transaction falls through the Rules. Leads with why it is classified so.
 *   C  Flow:       Rules on the left, what they set on the right, ribbons sized by matches.
 * Order and switches are held in memory and never saved. The evaluation is the real engine's.
 */
import {
  compileRules,
  evaluateRules,
  type RuleActions,
  type RuleCondition,
  type RuleEvaluation,
  type RuleSubject,
} from '@/server/services/rules/evaluator';
import type { RuleGrouping } from '../view';

export type VariantKey = 'A' | 'B' | 'C';
export const VARIANT_KEYS: readonly VariantKey[] = ['A', 'B', 'C'];

export type PartKind = 'payee' | 'category' | 'tag';
export interface ProtoPart {
  kind: PartKind;
  id: string;
  name: string;
}

export interface ProtoRule {
  id: string;
  name: string;
  enabled: boolean;
  conditions: RuleCondition[];
  /** The conditions in words. */
  words: string[];
  actions: RuleActions;
  parts: ProtoPart[];
  grouping: RuleGrouping;
  /** Transactions it matches now, all time. */
  matchCount: number;
}

export interface ProtoTransaction {
  id: string;
  description: string;
  counterpartyName: string | null;
  amountMinor: number;
  currency: string;
  bookingDate: string;
  accountId: string;
}

export interface ProtoData {
  rules: ProtoRule[];
  /** The latest Transactions, newest first. */
  transactions: ProtoTransaction[];
}

/** As if newly imported: no Payee yet, nothing locked. */
export function toSubject(transaction: Omit<ProtoTransaction, 'id' | 'currency'>): RuleSubject {
  return {
    accountId: transaction.accountId,
    bookingDate: transaction.bookingDate,
    amountMinor: transaction.amountMinor,
    rawDescription: transaction.description,
    counterpartyName: transaction.counterpartyName,
    payee: null,
    lockedFields: [],
    isInTransfer: false,
  };
}

export function compile(rules: readonly ProtoRule[]) {
  const payeeNames = new Map(
    rules.flatMap((rule) =>
      rule.parts.filter((part) => part.kind === 'payee').map((part) => [part.id, part.name]),
    ),
  );
  return compileRules(rules, { payeeNames });
}

const deciders = ({ payee, category, tags }: RuleEvaluation) =>
  new Set([payee, category, ...tags].flatMap((assignment) => assignment?.ruleId ?? []));

const outcome = ({ payee, category, tags }: RuleEvaluation) =>
  [payee?.id, category?.id, ...tags.map((tag) => tag.id).sort()].join('|');

export interface Reach {
  matched: number;
  /** Matched, and at least one field took this Rule's value. */
  decided: number;
}

export interface Replay {
  reach: ReadonlyMap<string, Reach>;
  outcomes: string[];
}

/** The latest Transactions run through the Rules in this order, as if newly imported. */
export function replay(
  rules: readonly ProtoRule[],
  transactions: readonly ProtoTransaction[],
): Replay {
  const compiled = compile(rules);
  const evaluations = transactions.map((item) => evaluateRules(compiled, toSubject(item)));
  const decidedBy = evaluations.map(deciders);
  return {
    reach: new Map(
      rules.map(({ id }) => [
        id,
        {
          matched: evaluations.filter((one) => one.matchedRuleIds.includes(id)).length,
          decided: decidedBy.filter((ids) => ids.has(id)).length,
        },
      ]),
    ),
    outcomes: evaluations.map(outcome),
  };
}
