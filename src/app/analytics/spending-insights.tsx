import { spendingInsight } from '@/lib/reporting/overview';
import { SPENDING_INSIGHTS, type SpendingInsights } from '@/server/services/analytics';
import { InsightCard } from './card/overview-row';
import { SectionCard, SectionEmpty } from './section';

/**
 * Analytics' Spending Insights, once its figures arrive, drawn as an insight Card: the last
 * complete month's spending against the months before it, whatever the Period (ADR-0016), each
 * complete month's bar, and its Transactions. Without two complete months to compare, a quiet
 * line says why instead.
 */
export async function SpendingInsightsSection({
  insights,
}: {
  insights: Promise<SpendingInsights>;
}) {
  const { flow, isEmpty, unconvertedCount } = await insights;
  // The insight card tells nothing without one; say why here, as the card would draw nothing.
  const insight = flow && spendingInsight(flow.months, flow.period);
  if (!flow || !insight) {
    return (
      <SectionCard name={SPENDING_INSIGHTS} unconverted={{ count: unconvertedCount }}>
        <SectionEmpty>
          {isEmpty
            ? 'No income or expense yet, so no month to compare.'
            : 'Not enough complete months yet to compare: the insight needs two.'}
        </SectionEmpty>
      </SectionCard>
    );
  }
  return <InsightCard flow={flow} unconvertedCount={unconvertedCount} />;
}
