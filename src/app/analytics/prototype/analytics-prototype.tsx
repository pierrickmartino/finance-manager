import type { PresetPeriod } from '@/lib/analytics/period';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { CardSection } from '../card-section';
import { ProfitAndLossSection } from '../profit-and-loss';
import { RecentTransactionsSection } from '../recent-transactions';
import { SpendingInsightsSection } from '../spending-insights';
import { loadProto } from './data';
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';
import type { VariantKey } from './variants';

/**
 * PROTOTYPE, throwaway. The question: what should `/analytics` look like with contemporary motion
 * and layout patterns, without losing exact figures and Drill-downs?
 *
 * Three variants on the existing route, switchable via `?variant=`, over the page's real data:
 * A, a timeline to scrub; B, a bento overview whose tiles expand in place; C, one sticky figure
 * that reshapes as its readings scroll by. No parameter shows the current page.
 */
export async function AnalyticsPrototype({
  variant,
  period,
}: {
  variant: VariantKey;
  period: PresetPeriod;
}) {
  const [ctx, fmt] = await Promise.all([getServiceContext(), getFormatter()]);
  const { data, view } = await loadProto(ctx, period, variant);
  const { sections, today } = view;
  // The page's real sections, for the parts a variant shows in full.
  const slots = {
    statement: <ProfitAndLossSection profitAndLoss={sections.profitAndLoss} fmt={fmt} />,
    recent: <RecentTransactionsSection recent={sections.recentTransactions} today={today} />,
    balances: <CardSection card={sections.accountBalances} heading="h2" />,
    spending: <CardSection card={sections.spendingByCategory} />,
    intervals: <CardSection card={sections.profitPerInterval} />,
    flow: <CardSection card={sections.incomeVsExpense} />,
    fx: <CardSection card={sections.eurFxRate} />,
    insight: <SpendingInsightsSection insights={sections.spendingInsights} />,
  };
  if (variant === 'A') return <VariantA data={data} slots={slots} />;
  if (variant === 'B') return <VariantB data={data} slots={slots} />;
  return <VariantC data={data} slots={slots} />;
}
