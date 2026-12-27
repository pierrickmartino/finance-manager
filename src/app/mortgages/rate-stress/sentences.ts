import type { Formatter } from '@/lib/format';
import type { RateStressBasis, WithheldReason } from '@/lib/mortgages/rate-stress';
import { wholeChf } from '@/lib/real-estate/format';

/** What the Rate stress test says in words, beside its figures. */

/**
 * How much of the debt a market rate would reach: one rate is tried on all of it, though a fixed
 * Tranche keeps its own until its Maturity date.
 */
export function exposureSentences(
  { owedMinor, saronMinor, notInTrancheMinor, nextFixed }: Omit<RateStressBasis, 'year'>,
  fmt: Formatter,
): string[] {
  const chf = (minor: number) => wholeChf(minor, fmt);
  return [
    ...(saronMinor > 0
      ? [
          `${chf(saronMinor)} (${fmt.percent(saronMinor / owedMinor)}) is SARON and follows the market now.`,
        ]
      : []),
    ...(nextFixed
      ? [
          `The next fixed Tranche, ${chf(nextFixed.owedMinor)}, matures on ${fmt.date(nextFixed.maturityDate)}.`,
        ]
      : []),
    ...(notInTrancheMinor > 0
      ? [`${chf(notInTrancheMinor)} is not in any Tranche, so its rate type is not known.`]
      : []),
  ];
}

const REASONS: Record<Exclude<WithheldReason['kind'], 'noInterest'>, string> = {
  shortData: 'the Transactions do not cover the last 12 months',
  noFxRate: 'an amount of the last 12 months has no FX rate to CHF',
  debtGrew: 'today’s debt is over a tenth above its average over the last 12 months',
};

/** Why the additional cost and the estimated Profit show a dash. */
export function withheldSentence(reason: WithheldReason): string {
  const why =
    reason.kind === 'noInterest'
      ? `no Mortgage interest was booked in the last 12 months for ${reason.mortgages.join(', ')}`
      : REASONS[reason.kind];
  return `Not compared with the last 12 months: ${why}.`;
}
