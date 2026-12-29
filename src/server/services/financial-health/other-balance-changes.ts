import { accountHref } from '@/lib/accounts/links';
import { BALANCE_CAUSES, type OtherBalanceCauses } from '@/lib/financial-health/wealth';
import { sum } from '../analytics/figures';
import { traceBalanceChanges } from '../analytics/other-balance-changes';
import type { AnalyticsProfitAndLoss } from '../analytics/profit-and-loss';
import type { HealthReading } from './reading';

const RANK = new Map(BALANCE_CAUSES.map(({ kind }, index) => [kind, index]));

/**
 * What Other balance changes are traced to over the Period, by kind of cause, then the largest
 * first. What no cause explains is told as it is: nothing says it is wrong. Causes that cancel out
 * are still told. Null with no cause and nothing to explain.
 */
export async function otherBalanceCauses(
  { ctx, reading }: HealthReading,
  { rows }: AnalyticsProfitAndLoss,
): Promise<OtherBalanceCauses | null> {
  const total = rows.find(({ id }) => id === 'otherBalanceChanges')?.value ?? 0;
  const traced = await traceBalanceChanges(ctx, reading);
  if (traced.length === 0 && total === 0) return null;
  const { period } = reading.page;
  const preset = period.kind === 'preset' ? period.preset : undefined;
  return {
    total,
    causes: traced
      .toSorted(
        (a, b) =>
          RANK.get(a.kind)! - RANK.get(b.kind)! ||
          Math.abs(b.amountMinor) - Math.abs(a.amountMinor),
      )
      .map(({ kind, account, amountMinor }) => ({
        kind,
        accountName: account.name,
        amount: amountMinor,
        href: accountHref(account.id, { period: preset }),
      })),
    notTraced: total - sum(traced.map(({ amountMinor }) => amountMinor)),
  };
}
