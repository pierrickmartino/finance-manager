import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { rowsHeight } from '@/lib/reporting/card-size';
import { cardFrame } from '@/lib/reporting/card';
import { RECENT_TRANSACTIONS } from '@/lib/reporting/recent-transactions';
import {
  analyticsHref,
  cardPeriodsFromParams,
  legacyPeriod,
  periodFromParams,
  periodPhrase,
  unpinnedPage,
} from '@/lib/analytics/period';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import {
  ACCOUNT_BALANCES,
  INCOME_AND_EXPENSE_PER_INTERVAL,
  INCOME_VS_EXPENSE,
  INCOME_VS_EXPENSE_SPEC,
  KEY_FIGURES,
  loadAnalytics,
  NET_CASH_FLOW,
  PROFIT_AND_LOSS,
  PROFIT_PER_INTERVAL,
  SPENDING_BY_CATEGORY,
  SPENDING_INSIGHTS,
} from '@/server/services/analytics';
import { AccountBalancesPrototypeSection } from './account-balances-prototype-section';
import { CardSection } from './card-section';
import { KeyFiguresPlaceholder, KeyFiguresSection } from './key-figures';
import { ProfitAndLossSection } from './profit-and-loss';
import { RecentTransactionsSection } from './recent-transactions';
import { StreamedSection } from './section';
import { PeriodControl } from './period-control';
import { SpendingInsightsSection } from './spending-insights';
import { CardPlaceholder } from './card/card-placeholder';

export const metadata: Metadata = { title: 'Analytics · Finance Manager' };

/** Income vs. expense before its figures arrive: its two areas, as tall as a new chart Card. */
const INCOME_VS_EXPENSE_FRAME = cardFrame(INCOME_VS_EXPENSE_SPEC);

/**
 * A row of sections: side by side on wide screens, one after the other below. Each takes one
 * grid row: the insight and Recent transactions cards span two there, which would leave
 * an empty row here.
 */
const ROW_CLASS = 'grid min-w-0 grid-cols-1 gap-5 lg:*:row-span-1';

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
 * shell and the Period control render at once; each section streams in behind its own placeholder and error boundary
 * (./section), and is drawn by Analytics' Cards (GLOSSARY: Card).
 *
 * Adding a section: its service module (src/server/services/analytics), and a `StreamedSection`
 * below drawing it (a `CardSection` for one drawn as a Card).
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
  const { sections, today, reading } = await loadAnalytics(ctx, chosen, cardPeriods);
  // The Period is read from no earlier than the first Transaction; the phrase gives those dates.
  const { period } = reading;
  const retryHref = analyticsHref(reading.page);
  // PROTOTYPE, throwaway: the Account balances redesign's variant, never in production.
  const prototypeVariant =
    process.env.NODE_ENV !== 'production' && typeof params.variant === 'string'
      ? params.variant
      : null;

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className={PAGE_TITLE_CLASS}>Analytics</h1>
        <p className="text-muted">Your finances over the Period you choose, up to today.</p>
      </header>
      <PeriodControl
        key={analyticsHref(unpinnedPage(period))}
        preset={chosen.preset}
        phrase={periodPhrase(period, reading)}
        today={today}
        cardPeriods={cardPeriods}
      />
      <div className="grid min-w-0 grid-cols-1 gap-5">
        {/* Key figures: four tiles in a row on wide screens, 2×2 below. */}
        <StreamedSection
          name={KEY_FIGURES}
          retryHref={retryHref}
          placeholder={<KeyFiguresPlaceholder />}
        >
          <KeyFiguresSection keyFigures={sections.keyFigures} fmt={fmt} />
        </StreamedSection>
        {/* Income vs. expense beside the whole Period's statement. */}
        <div className={`${ROW_CLASS} lg:grid-cols-2`}>
          <StreamedSection
            name={INCOME_VS_EXPENSE}
            retryHref={retryHref}
            isCard
            placeholder={
              <CardPlaceholder
                name={INCOME_VS_EXPENSE}
                shape={INCOME_VS_EXPENSE_FRAME.placeholder}
                height={rowsHeight(INCOME_VS_EXPENSE_FRAME.sizes.initial.h)}
              />
            }
          >
            <CardSection
              card={sections.incomeVsExpense}
              section="income-vs-expense"
              empty="no income or expense"
            />
          </StreamedSection>
          <StreamedSection name={PROFIT_AND_LOSS} retryHref={retryHref}>
            <ProfitAndLossSection profitAndLoss={sections.profitAndLoss} fmt={fmt} />
          </StreamedSection>
        </div>
        {/* Spending by Category beside what came in and went out per interval. */}
        <div className={`${ROW_CLASS} lg:grid-cols-2`}>
          <StreamedSection name={SPENDING_BY_CATEGORY} retryHref={retryHref} isCard>
            <CardSection
              card={sections.spendingByCategory}
              section="spending-by-category"
              empty="no expense"
            />
          </StreamedSection>
          <StreamedSection name={INCOME_AND_EXPENSE_PER_INTERVAL} retryHref={retryHref} isCard>
            <CardSection
              card={sections.incomeAndExpensePerInterval}
              section="income-and-expense-per-interval"
              empty="no income or expense"
            />
          </StreamedSection>
        </div>
        {/* Account balances, the net per interval and the latest Transactions. */}
        <div className={`${ROW_CLASS} lg:grid-cols-3`}>
          <StreamedSection name={ACCOUNT_BALANCES} retryHref={retryHref} isCard>
            {/* PROTOTYPE, throwaway: `?variant=A|B|C` swaps in a redesign of this card. */}
            {prototypeVariant ? (
              <AccountBalancesPrototypeSection
                card={sections.accountBalances}
                variant={prototypeVariant}
              />
            ) : (
              <CardSection card={sections.accountBalances} empty="no Accounts" />
            )}
          </StreamedSection>
          <StreamedSection name={NET_CASH_FLOW} retryHref={retryHref} isCard>
            <CardSection
              card={sections.netCashFlow}
              section="net-cash-flow"
              empty="no Transactions"
            />
          </StreamedSection>
          <StreamedSection name={RECENT_TRANSACTIONS} retryHref={retryHref}>
            <RecentTransactionsSection recent={sections.recentTransactions} today={today} />
          </StreamedSection>
        </div>
        {/* Profit per interval beside the spending insights. */}
        <div className={`${ROW_CLASS} lg:grid-cols-2`}>
          <StreamedSection name={PROFIT_PER_INTERVAL} retryHref={retryHref} isCard>
            <CardSection
              card={sections.profitPerInterval}
              section="profit-per-interval"
              empty="no income, expense or Capital"
            />
          </StreamedSection>
          <StreamedSection name={SPENDING_INSIGHTS} retryHref={retryHref}>
            <SpendingInsightsSection flow={sections.spendingInsights} />
          </StreamedSection>
        </div>
      </div>
    </section>
  );
}
