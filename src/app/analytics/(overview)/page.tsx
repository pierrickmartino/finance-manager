import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RECENT_TRANSACTIONS } from '@/lib/reporting/recent-transactions';
import { cardTitleId } from '@/lib/analytics/links';
import { ALL_TRANSACTIONS, periodTransactions } from '@/lib/analytics/section-transactions';
import {
  analyticsHref,
  cardPeriodsFromParams,
  legacyPeriod,
  periodDates,
  periodFromParams,
  unknownCardPeriods,
  unknownPeriod,
  unpinnedPage,
  type PinnableSection,
} from '@/lib/analytics/period';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import {
  ACCOUNT_BALANCES,
  CAPITAL_MOVEMENTS,
  EUR_FX_RATE,
  INCOME_BY_CATEGORY,
  INCOME_VS_EXPENSE,
  KEY_FIGURES,
  loadAnalytics,
  PROFIT_AND_LOSS,
  PROFIT_PER_INTERVAL,
  SPENDING_BY_CATEGORY,
  SPENDING_INSIGHTS,
} from '@/server/services/analytics';
import { CardGroup } from '../card-group';
import { CardSection } from '../card-section';
import { CritiquePrompt } from '../critique-prompt';
import { KeyFiguresPlaceholder, KeyFiguresSection } from '../key-figures';
import { ProfitAndLossSection } from '../profit-and-loss';
import { RecentTransactionsSection } from '../recent-transactions';
import { StreamedSection } from '../section';
import {
  ASIDE_CLASS,
  BODY_CLASS,
  CARD_GROUPS_CLASS,
  CARD_PAIR_CLASS,
  PAGE_CLASS,
  PARTS_CLASS,
  BREAKDOWN_GROUP,
  PLACEHOLDER_BLOCK_CLASS,
  SPINE_CLASS,
} from '../page-grid';
import { PeriodControl } from '../period-control';
import { LandOn } from '@/components/land-on';
import { PeriodPendingProvider, PeriodPendingRegion } from '../period-pending';
import { SpendingInsightsSection } from '../spending-insights';
import { IncomeVsExpensePlaceholder } from '../card/income-vs-expense-card';

/** Each pinnable section's name, for the header to say whose pin it could not read. */
const SECTION_NAMES: Record<PinnableSection, string> = {
  'income-vs-expense': INCOME_VS_EXPENSE,
  'capital-movements': CAPITAL_MOVEMENTS,
  'income-by-category': INCOME_BY_CATEGORY,
  'spending-by-category': SPENDING_BY_CATEGORY,
  'profit-and-loss': PROFIT_AND_LOSS,
  'profit-per-interval': PROFIT_PER_INTERVAL,
  'eur-fx-rate': EUR_FX_RATE,
};

export const metadata: Metadata = { title: 'Analytics · Finance Manager' };

/**
 * Analytics (GLOSSARY, ADR-0016, ADR-0021): one fixed page of reports, read over the Period preset
 * in the URL's `period` (Last 12 months when missing or unknown).
 *
 * Its URL: some Cards may be pinned to their own Card Period (GLOSSARY, ADR-0018), one parameter
 * each beside the Period: `income-vs-expense`, `capital-movements`, `income-by-category`, `spending-by-category`,
 * `profit-and-loss`, `profit-per-interval` and `eur-fx-rate`, each `=<slug>`. A bare visit has none. A former link redirects to its nearest Period, keeping any pins: a Period
 * view's `period`, a Span's `span`, or a custom start date's `from`. A former
 * `categories-per-interval` pin is dropped: that table is a page of its own (./categories,
 * GLOSSARY: Categories per interval). So are a former `income-and-expense-per-interval` or
 * `net-cash-flow` pin: those Cards were folded into Profit per interval (ADR-0030).
 *
 * Its layout (./page-grid): the header (the title beside the Period control, the Critique
 * prompt's button before it: ../critique-prompt.tsx, ADR-0040), then the Key
 * figures as one ruled row; under them, Profit and loss ruled as a ledger with the spending
 * insight under it, and beside them what stands today: Recent transactions, then Account
 * balances. Under both, the page's full width, the Cards read over the Period (GLOSSARY: Card):
 * Income by Category beside Spending by Category, then Income vs. expense beside the EUR FX rate
 * (GLOSSARY: EUR FX rate Card), then Profit per interval (ADR-0030, ADR-0031), then Capital
 * movements, last, as most Periods have none and it is then one line (ADR-0065).
 *
 * Its loading: the skeleton (./loading.tsx) draws that grid from the same classes and the
 * sections' own placeholders, until the shell renders at once; then each section streams in on
 * its own, behind its placeholder and its own error boundary (./section), so a slow or failed
 * section holds up nothing else.
 *
 * Adding a section: its service module (src/server/services/analytics), a `StreamedSection` below
 * drawing it, and its placeholder in the skeleton. One drawn as a Card also adds its variant to
 * the Card union (src/lib/analytics/cards.ts) and its component with its declaration (./card),
 * listed in `CardSection`.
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
  const [ctx, fmt] = await Promise.all([getServiceContext(), getFormatter()]);
  const chosen = periodFromParams(params);
  // Started now, and awaited by the section that shows each (nothing is awaited in between).
  const { sections, today, presetDates, hasTransactions, reading, readingFor } =
    await loadAnalytics(ctx, chosen, cardPeriods, fmt.date);
  // The Period is read from no earlier than the first Transaction; the phrase gives those dates.
  const { period } = reading;
  // What a failed section links to meanwhile: the Transactions over the days it reads.
  const pageTransactions = periodTransactions(reading);
  const pinnableTransactions = (section: PinnableSection) => {
    const { reading: read, periodName } = readingFor(section);
    return periodTransactions(read, periodName);
  };

  return (
    <PeriodPendingProvider>
      <section className={PAGE_CLASS}>
        <PeriodControl
          key={analyticsHref(unpinnedPage(period))}
          title="Analytics"
          preset={chosen.preset}
          dates={periodDates(reading, fmt.date)}
          presetDates={presetDates}
          today={today}
          cardPeriods={cardPeriods}
          unknownPeriod={unknownPeriod(params)}
          unknownCardPeriods={unknownCardPeriods(params).map(({ section, slug }) => ({
            name: SECTION_NAMES[section],
            slug,
          }))}
          beside={
            <CritiquePrompt
              page={{ period: chosen, cardPeriods }}
              hasTransactions={hasTransactions}
            />
          }
        />
        <PeriodPendingRegion className={PARTS_CLASS}>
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
                placeholderBlock={PLACEHOLDER_BLOCK_CLASS.profitAndLoss}
              >
                <ProfitAndLossSection profitAndLoss={sections.profitAndLoss} fmt={fmt} />
              </StreamedSection>
              <StreamedSection
                name={SPENDING_INSIGHTS}
                transactions={pageTransactions}
                placeholderBlock={PLACEHOLDER_BLOCK_CLASS.spendingInsights}
                isPlaceholderTitleQuiet
              >
                <SpendingInsightsSection insights={sections.spendingInsights} />
              </StreamedSection>
            </div>
            {/* Beside it: what stands today, whatever the Period. */}
            <aside className={ASIDE_CLASS}>
              <StreamedSection
                name={RECENT_TRANSACTIONS}
                transactions={ALL_TRANSACTIONS}
                placeholderBlock={PLACEHOLDER_BLOCK_CLASS.recentTransactions}
              >
                <RecentTransactionsSection recent={sections.recentTransactions} today={today} />
              </StreamedSection>
              <StreamedSection
                name={ACCOUNT_BALANCES}
                transactions={ALL_TRANSACTIONS}
                frame="card"
                heading="h2"
                placeholderBlock={PLACEHOLDER_BLOCK_CLASS.accountBalances}
              >
                <CardSection card={sections.accountBalances} heading="h2" />
              </StreamedSection>
            </aside>
            {/* Under both, the page's full width: the Cards read over the Period. */}
            <div className={CARD_GROUPS_CLASS}>
              <CardGroup title={BREAKDOWN_GROUP}>
                <div className={CARD_PAIR_CLASS}>
                  <StreamedSection
                    name={INCOME_BY_CATEGORY}
                    transactions={pinnableTransactions('income-by-category')}
                    frame="card"
                    placeholderBlock={PLACEHOLDER_BLOCK_CLASS.categoryRing}
                  >
                    <CardSection card={sections.incomeByCategory} section="income-by-category" />
                    {/* Financial health links to this Card. */}
                    <LandOn id={cardTitleId('income-by-category')} />
                  </StreamedSection>
                  <StreamedSection
                    name={SPENDING_BY_CATEGORY}
                    transactions={pinnableTransactions('spending-by-category')}
                    frame="card"
                    placeholderBlock={PLACEHOLDER_BLOCK_CLASS.categoryRing}
                  >
                    <CardSection
                      card={sections.spendingByCategory}
                      section="spending-by-category"
                    />
                  </StreamedSection>
                </div>
                <div className={CARD_PAIR_CLASS}>
                  <StreamedSection
                    name={INCOME_VS_EXPENSE}
                    transactions={pinnableTransactions('income-vs-expense')}
                    frame="card"
                    placeholder={<IncomeVsExpensePlaceholder name={INCOME_VS_EXPENSE} />}
                  >
                    <CardSection card={sections.incomeVsExpense} section="income-vs-expense" />
                  </StreamedSection>
                  <StreamedSection
                    name={EUR_FX_RATE}
                    transactions={pinnableTransactions('eur-fx-rate')}
                    frame="card"
                    placeholderBlock={PLACEHOLDER_BLOCK_CLASS.eurFxRate}
                  >
                    <CardSection card={sections.eurFxRate} section="eur-fx-rate" />
                  </StreamedSection>
                </div>
                <StreamedSection
                  name={PROFIT_PER_INTERVAL}
                  transactions={pinnableTransactions('profit-per-interval')}
                  frame="card"
                  placeholderBlock={PLACEHOLDER_BLOCK_CLASS.profitPerInterval}
                >
                  <CardSection card={sections.profitPerInterval} section="profit-per-interval" />
                </StreamedSection>
                <StreamedSection
                  name={CAPITAL_MOVEMENTS}
                  transactions={pinnableTransactions('capital-movements')}
                  frame="card"
                  placeholderBlock={PLACEHOLDER_BLOCK_CLASS.capitalMovements}
                >
                  <CardSection card={sections.capitalMovements} section="capital-movements" />
                </StreamedSection>
              </CardGroup>
            </div>
          </div>
        </PeriodPendingRegion>
      </section>
    </PeriodPendingProvider>
  );
}
