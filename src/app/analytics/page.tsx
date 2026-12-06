import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RECENT_TRANSACTIONS } from '@/lib/reporting/recent-transactions';
import { ALL_TRANSACTIONS, periodTransactions } from '@/lib/analytics/section-transactions';
import {
  analyticsHref,
  cardPeriodsFromParams,
  legacyPeriod,
  periodDates,
  periodFromParams,
  unpinnedPage,
  type PinnableSection,
} from '@/lib/analytics/period';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import {
  ACCOUNT_BALANCES,
  INCOME_AND_EXPENSE_PER_INTERVAL,
  INCOME_VS_EXPENSE,
  KEY_FIGURES,
  loadAnalytics,
  NET_CASH_FLOW,
  PROFIT_AND_LOSS,
  PROFIT_PER_INTERVAL,
  SPENDING_BY_CATEGORY,
  SPENDING_INSIGHTS,
} from '@/server/services/analytics';
import { CardGroup } from './card-group';
import { CardSection } from './card-section';
import { KeyFiguresPlaceholder, KeyFiguresSection } from './key-figures';
import { ProfitAndLossSection } from './profit-and-loss';
import { RecentTransactionsSection } from './recent-transactions';
import { StreamedSection } from './section';
import { PeriodControl } from './period-control';
import { SpendingInsightsSection } from './spending-insights';
import { IncomeVsExpensePlaceholder } from './card/income-vs-expense-card';

export const metadata: Metadata = { title: 'Analytics · Finance Manager' };

/**
 * The page under its Key figures, from `lg` up: three equal columns. Profit and loss, the spine,
 * takes the first two, the quiet spending insight under it; the aside (Recent transactions) the
 * third, down two rows; the Cards' two groups stand under the spine, their Cards paired, so each
 * is one column wide. Below `lg`, one column in the DOM's order: the statement and the insight,
 * the aside, then the groups.
 * Generous between those parts, tighter within them.
 */
const BODY_CLASS = 'grid min-w-0 grid-cols-1 gap-x-5 gap-y-10 lg:grid-cols-3';
const SPINE_CLASS = 'flex min-w-0 flex-col gap-8 lg:col-span-2';
const ASIDE_CLASS = 'flex min-w-0 flex-col gap-5 lg:col-start-3 lg:row-span-2 lg:row-start-1';
/** The Cards' two groups, under the spine, spaced as the page's parts are. */
const CARD_GROUPS_CLASS = 'flex min-w-0 flex-col gap-10 lg:col-span-2';

/**
 * Analytics (GLOSSARY, ADR-0016, ADR-0021): one fixed page of reports read over the Period preset
 * in the URL's `period` (Last 12 months when missing or unknown); a former Period view's `period`
 * link, a former Span's `span` link, or a former custom start date's `from` link, redirects to its
 * nearest Period, keeping any pins. Some Cards may be pinned to their own Card Period (GLOSSARY, ADR-0018), one
 * parameter each beside the Period (`income-vs-expense=<slug>`,
 * `spending-by-category=<slug>`, `profit-and-loss=<slug>`,
 * `income-and-expense-per-interval=<slug>`, `net-cash-flow=<slug>`,
 * `profit-per-interval=<slug>`); a bare visit has none, and a former link carries none. A former
 * `categories-per-interval=<slug>` pin is dropped: that table is a page of its own now
 * (./categories, GLOSSARY: Categories per interval). The
 * shell and its header (the title beside the Period control) render at once; each section streams in behind its own placeholder and error boundary
 * (./section), and is drawn by Analytics' Cards (GLOSSARY: Card).
 *
 * Adding a section: its service module (src/server/services/analytics), and a `StreamedSection`
 * below drawing it. One drawn as a Card also adds its variant to the Card union
 * (src/lib/analytics/cards.ts) and its component with its declaration (./card), listed in
 * `CardSection`.
 */
export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{
    period?: string | string[];
    from?: string | string[];
    span?: string | string[];
    [section: string]: string | string[] | undefined;
  }>;
}) {
  const params = await searchParams;
  const legacy = legacyPeriod(params);
  const cardPeriods = cardPeriodsFromParams(params);
  if (legacy) redirect(analyticsHref({ period: legacy, cardPeriods }));
  const ctx = await getServiceContext();
  const fmt = await getFormatter();
  const chosen = periodFromParams(params);
  // Started now, and awaited by the section that shows each (nothing is awaited in between).
  const { sections, today, reading, readingFor } = await loadAnalytics(ctx, chosen, cardPeriods);
  // The Period is read from no earlier than the first Transaction; the phrase gives those dates.
  const { period } = reading;
  // What a failed section links to meanwhile: the Transactions over the days it reads.
  const pageTransactions = periodTransactions(reading);
  const pinnableTransactions = (section: PinnableSection) => {
    const { reading: read, periodName } = readingFor(section);
    return periodTransactions(read, periodName);
  };

  return (
    <section className="flex flex-col gap-5">
      <PeriodControl
        key={analyticsHref(unpinnedPage(period))}
        title="Analytics"
        preset={chosen.preset}
        dates={periodDates(reading)}
        today={today}
        cardPeriods={cardPeriods}
      />
      <div className="flex min-w-0 flex-col gap-10">
        {/* Key figures: Net worth and Net cash flow, one ruled row at every width. */}
        <StreamedSection
          name={KEY_FIGURES}
          transactions={pageTransactions}
          placeholder={<KeyFiguresPlaceholder />}
        >
          <KeyFiguresSection keyFigures={sections.keyFigures} fmt={fmt} />
        </StreamedSection>
        <div className={BODY_CLASS}>
          {/* The spine: the whole Period's statement, ruled as a ledger, then the insight on it. */}
          <div className={SPINE_CLASS}>
            <StreamedSection
              name={PROFIT_AND_LOSS}
              transactions={pinnableTransactions('profit-and-loss')}
              frame="ledger"
            >
              <ProfitAndLossSection profitAndLoss={sections.profitAndLoss} fmt={fmt} />
            </StreamedSection>
            <StreamedSection name={SPENDING_INSIGHTS} transactions={pageTransactions}>
              <SpendingInsightsSection insights={sections.spendingInsights} />
            </StreamedSection>
          </div>
          {/* Beside it: the latest Transactions. */}
          <aside className={ASIDE_CLASS}>
            <StreamedSection name={RECENT_TRANSACTIONS} transactions={ALL_TRANSACTIONS}>
              <RecentTransactionsSection recent={sections.recentTransactions} today={today} />
            </StreamedSection>
          </aside>
          {/* The Cards, in two groups: where money stands and went, then each read per Interval. */}
          <div className={CARD_GROUPS_CLASS}>
            <CardGroup title="Balances and categories">
              <StreamedSection name={ACCOUNT_BALANCES} transactions={ALL_TRANSACTIONS} frame="card">
                <CardSection card={sections.accountBalances} />
              </StreamedSection>
              <StreamedSection
                name={SPENDING_BY_CATEGORY}
                transactions={pinnableTransactions('spending-by-category')}
                frame="card"
              >
                <CardSection card={sections.spendingByCategory} section="spending-by-category" />
              </StreamedSection>
            </CardGroup>
            <CardGroup title="Per interval">
              <StreamedSection
                name={INCOME_VS_EXPENSE}
                transactions={pinnableTransactions('income-vs-expense')}
                frame="card"
                placeholder={<IncomeVsExpensePlaceholder name={INCOME_VS_EXPENSE} />}
              >
                <CardSection card={sections.incomeVsExpense} section="income-vs-expense" />
              </StreamedSection>
              <StreamedSection
                name={INCOME_AND_EXPENSE_PER_INTERVAL}
                transactions={pinnableTransactions('income-and-expense-per-interval')}
                frame="card"
              >
                <CardSection
                  card={sections.incomeAndExpensePerInterval}
                  section="income-and-expense-per-interval"
                />
              </StreamedSection>
              <StreamedSection
                name={NET_CASH_FLOW}
                transactions={pinnableTransactions('net-cash-flow')}
                frame="card"
              >
                <CardSection card={sections.netCashFlow} section="net-cash-flow" />
              </StreamedSection>
              <StreamedSection
                name={PROFIT_PER_INTERVAL}
                transactions={pinnableTransactions('profit-per-interval')}
                frame="card"
              >
                <CardSection card={sections.profitPerInterval} section="profit-per-interval" />
              </StreamedSection>
            </CardGroup>
          </div>
        </div>
      </div>
    </section>
  );
}
