import type { ReactElement } from 'react';
import { PAGE_TITLE_CLASS, PLACEHOLDER_CLASS } from '@/components/surface';
import { RECENT_TRANSACTIONS } from '@/lib/reporting/recent-transactions';
import {
  ACCOUNT_BALANCES,
  EUR_FX_RATE,
  INCOME_VS_EXPENSE,
  PROFIT_AND_LOSS,
  PROFIT_PER_INTERVAL,
  SPENDING_BY_CATEGORY,
  SPENDING_INSIGHTS,
} from '@/server/services/analytics';
import { IncomeVsExpensePlaceholder } from '../card/income-vs-expense-card';
import { CardGroup } from '../card-group';
import { KeyFiguresPlaceholder } from '../key-figures';
import {
  ASIDE_CLASS,
  BODY_CLASS,
  CARD_GROUPS_CLASS,
  CARD_HALF_CLASS,
  CARD_PAIR_CLASS,
  PAGE_CLASS,
  PARTS_CLASS,
  PERIOD_GROUP,
  PERIOD_HEADER_CLASS,
  PLACEHOLDER_BLOCK_CLASS,
  SPINE_CLASS,
} from '../page-grid';
import { SectionPlaceholder } from '../section';

/**
 * Shown the moment Analytics is opened, until its shell renders: the page's own grid
 * (./page-grid), each section as its own placeholder at about its loaded height
 * (`PLACEHOLDER_BLOCK_CLASS`), so nothing moves when the shell takes over
 * and each section then streams in where its placeholder stood. Only the Period's dates and its
 * control wait, as quiet blocks in the header.
 */
export default function Loading(): ReactElement {
  return (
    <section aria-label="Loading Analytics" aria-busy="true" className={PAGE_CLASS}>
      <header className={PERIOD_HEADER_CLASS}>
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h1 className={PAGE_TITLE_CLASS}>Analytics</h1>
          <div className={`${PLACEHOLDER_CLASS} h-3 w-36`} />
        </div>
        <div className={`${PLACEHOLDER_CLASS} h-8 w-72 max-w-full`} />
      </header>
      <div className={PARTS_CLASS}>
        <KeyFiguresPlaceholder />
        <div className={BODY_CLASS}>
          <div className={SPINE_CLASS}>
            <SectionPlaceholder
              name={PROFIT_AND_LOSS}
              frame="ledger"
              blockClassName={PLACEHOLDER_BLOCK_CLASS.profitAndLoss}
            />
            <SectionPlaceholder
              name={SPENDING_INSIGHTS}
              frame="tile"
              blockClassName={PLACEHOLDER_BLOCK_CLASS.spendingInsights}
              isTitleQuiet
            />
          </div>
          <aside className={ASIDE_CLASS}>
            <SectionPlaceholder
              name={RECENT_TRANSACTIONS}
              frame="tile"
              blockClassName={PLACEHOLDER_BLOCK_CLASS.recentTransactions}
            />
            <SectionPlaceholder
              name={ACCOUNT_BALANCES}
              frame="card"
              heading="h2"
              blockClassName={PLACEHOLDER_BLOCK_CLASS.accountBalances}
            />
          </aside>
          <div className={CARD_GROUPS_CLASS}>
            <CardGroup title={PERIOD_GROUP}>
              <div className={CARD_PAIR_CLASS}>
                <SectionPlaceholder
                  name={SPENDING_BY_CATEGORY}
                  frame="card"
                  blockClassName={PLACEHOLDER_BLOCK_CLASS.spendingByCategory}
                />
                <IncomeVsExpensePlaceholder name={INCOME_VS_EXPENSE} />
              </div>
              <SectionPlaceholder
                name={PROFIT_PER_INTERVAL}
                frame="card"
                blockClassName={PLACEHOLDER_BLOCK_CLASS.profitPerInterval}
              />
              <div className={CARD_HALF_CLASS}>
                <SectionPlaceholder
                  name={EUR_FX_RATE}
                  frame="card"
                  blockClassName={PLACEHOLDER_BLOCK_CLASS.eurFxRate}
                />
              </div>
            </CardGroup>
          </div>
        </div>
      </div>
    </section>
  );
}
