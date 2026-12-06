import type { ReactElement } from 'react';
import { PAGE_TITLE_CLASS, PLACEHOLDER_CLASS } from '@/components/surface';
import { RECENT_TRANSACTIONS } from '@/lib/reporting/recent-transactions';
import {
  ACCOUNT_BALANCES,
  INCOME_AND_EXPENSE_PER_INTERVAL,
  INCOME_VS_EXPENSE,
  NET_CASH_FLOW,
  PROFIT_AND_LOSS,
  PROFIT_PER_INTERVAL,
  SPENDING_BY_CATEGORY,
  SPENDING_INSIGHTS,
} from '@/server/services/analytics';
import { IncomeVsExpensePlaceholder } from './card/income-vs-expense-card';
import { CardGroup } from './card-group';
import { KeyFiguresPlaceholder } from './key-figures';
import {
  ASIDE_CLASS,
  BALANCES_GROUP,
  BODY_CLASS,
  CARD_GROUPS_CLASS,
  PAGE_CLASS,
  PARTS_CLASS,
  PERIOD_HEADER_CLASS,
  PER_INTERVAL_GROUP,
  SPINE_CLASS,
} from './page-grid';
import { SectionPlaceholder } from './section';

/** The Per interval group's Cards after Income vs. expense, which has a placeholder of its own. */
const PER_INTERVAL_CARDS = [INCOME_AND_EXPENSE_PER_INTERVAL, NET_CASH_FLOW, PROFIT_PER_INTERVAL];

/**
 * Shown the moment Analytics is opened, until its shell renders: the page's own grid
 * (./page-grid), each section as its own placeholder, so nothing moves when the shell takes over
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
            <SectionPlaceholder name={PROFIT_AND_LOSS} frame="ledger" />
            <SectionPlaceholder name={SPENDING_INSIGHTS} frame="tile" />
          </div>
          <aside className={ASIDE_CLASS}>
            <SectionPlaceholder name={RECENT_TRANSACTIONS} frame="tile" />
          </aside>
          <div className={CARD_GROUPS_CLASS}>
            <CardGroup title={BALANCES_GROUP}>
              <SectionPlaceholder name={ACCOUNT_BALANCES} frame="card" />
              <SectionPlaceholder name={SPENDING_BY_CATEGORY} frame="card" />
            </CardGroup>
            <CardGroup title={PER_INTERVAL_GROUP}>
              <IncomeVsExpensePlaceholder name={INCOME_VS_EXPENSE} />
              {PER_INTERVAL_CARDS.map((name) => (
                <SectionPlaceholder key={name} name={name} frame="card" />
              ))}
            </CardGroup>
          </div>
        </div>
      </div>
    </section>
  );
}
