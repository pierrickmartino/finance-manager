import type { Formatter } from '@/lib/format';
import {
  type RateStressBasis,
  type WithheldReason,
  withheldWords,
} from '@/lib/mortgages/rate-stress';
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

/** Why the additional cost and the estimated Profit show a dash. */
export function withheldSentence(reason: WithheldReason): string {
  return `Not compared with the last 12 months: ${withheldWords(reason)}.`;
}
