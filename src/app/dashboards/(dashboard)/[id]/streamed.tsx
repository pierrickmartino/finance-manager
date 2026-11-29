import { Suspense } from 'react';
import { rowsHeight } from '@/lib/reporting/board';
import { cardFrame } from '@/lib/reporting/card';
import { RECENT_TRANSACTIONS } from '@/lib/reporting/recent-transactions';
import type { ChartSource } from '@/lib/reporting/chart-data';
import type { Widget } from '@/server/services/reporting';
import { CardErrorBoundary } from './overview/card-error-boundary';
import { TilePlaceholder, WidgetCardPlaceholder } from './overview/card-placeholder';
import { InsightCard, NetWorthCard, RecentTransactionsCard } from './overview/overview-row';
import type { RecentTransactionRow } from './overview/recent-transaction-row';
import { BOARD_CARD_CLASS, BoardCell, BoardGrid, type BoardCard } from './overview/widget-board';
import { WidgetCard } from './overview/widget-card';

/*
 * The Dashboard Story's parts that wait on a query, each streamed in behind its own Suspense
 * boundary so the page shell renders at once. Each Widget's card is a promise started once
 * by the page and shared: its card and the overview row read the same one, so no query runs twice.
 */

/** The cards that loaded; one that failed unexpectedly is left out (its own card says so). */
async function loadedCards(cards: Promise<BoardCard>[]): Promise<BoardCard[]> {
  const results = await Promise.allSettled(cards);
  return results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
}

/** A Widget with its card still on its way: the Widget alone is enough for its placeholder. */
export interface StreamedWidget {
  widget: Widget;
  card: Promise<BoardCard>;
}

async function StreamedCard({ card }: { card: Promise<BoardCard> }) {
  return <WidgetCard card={await card} className={BOARD_CARD_CLASS} />;
}

/**
 * The board, each Widget's card streamed in as soon as its own query finishes, in any order.
 * Until then, its cell holds a placeholder of the card's size with the Widget's name.
 */
export function StreamedBoard({ cards }: { cards: StreamedWidget[] }) {
  return (
    <BoardGrid>
      {cards.map(({ widget, card }) => {
        // Before the query has run there is no data: the card is framed from the Widget alone.
        const frame = cardFrame({ ...widget, data: null });
        const shape = frame.placeholder;
        const height = rowsHeight(widget.layout?.h ?? frame.sizes.initial.h);
        return (
          <BoardCell key={widget.id} layout={widget.layout}>
            <CardErrorBoundary name={widget.name}>
              <Suspense
                fallback={
                  <WidgetCardPlaceholder name={widget.name} shape={shape} height={height} />
                }
              >
                <StreamedCard card={card} />
              </Suspense>
            </CardErrorBoundary>
          </BoardCell>
        );
      })}
    </BoardGrid>
  );
}

/** The headline's Net worth trend; if it failed, the headline stands without it. */
async function loadedTrend(trend: Promise<ChartSource | null>): Promise<ChartSource | null> {
  const [result] = await Promise.allSettled([trend]);
  return result.status === 'fulfilled' ? result.value : null;
}

async function StreamedNetWorthAndInsight({
  cards,
  trend,
}: {
  cards: Promise<BoardCard>[];
  trend: Promise<ChartSource | null>;
}) {
  const [loaded, loadedTrendData] = await Promise.all([loadedCards(cards), loadedTrend(trend)]);
  return (
    <>
      <NetWorthCard cards={loaded} trend={loadedTrendData} />
      <InsightCard cards={loaded} />
    </>
  );
}

async function StreamedRecent({ recent }: { recent: Promise<RecentTransactionRow[]> }) {
  return <RecentTransactionsCard recent={await recent} />;
}

/**
 * The overview row's cards. The net worth and insight cards are worked out from every card
 * (and the headline's Net worth trend), so they wait for all of them; Recent transactions has a
 * query of its own and arrives on its own.
 */
export function StreamedOverview({
  cards,
  trend,
  recent,
}: {
  cards: Promise<BoardCard>[];
  trend: Promise<ChartSource | null>;
  recent: Promise<RecentTransactionRow[]>;
}) {
  return (
    <>
      <Suspense
        fallback={
          <>
            <TilePlaceholder label="Net worth" className="lg:row-span-2" />
            <TilePlaceholder label="This month's insight" className="lg:row-span-2" />
          </>
        }
      >
        <StreamedNetWorthAndInsight cards={cards} trend={trend} />
      </Suspense>
      <Suspense
        fallback={<TilePlaceholder label={RECENT_TRANSACTIONS} className="lg:row-span-2" />}
      >
        <StreamedRecent recent={recent} />
      </Suspense>
    </>
  );
}
