import { ViewTransition, type ReactElement, type ReactNode } from 'react';
import { InsightCard, NetWorthCard, RecentTransactionsCard } from './overview-row';
import type { RecentTransactionRow } from './recent-transaction-row';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import type { WidgetCardData } from '@/lib/reporting/card';
import type { ChartSource } from '@/lib/reporting/chart-data';

interface DashboardOverviewProps {
  dashboardId: string;
  dashboardName: string;
  /** Under the name: what the Dashboard tells, or that it's being edited. */
  subtitle: ReactNode;
  /** Beside the name: Edit Dashboard, or Edit mode's Add Widget and Done. */
  actions: ReactNode;
  /** Whether the Dashboard has no Widgets: known from the Dashboard itself, before any query. */
  isEmpty: boolean;
  /** The overview row's cards: drawn as they are (`OverviewCards`), or streamed in by the Story. */
  overview: ReactNode;
  /** The Widgets' board: drawn as it is, streamed in card by card, or Edit mode's (ADR-0010). */
  board: ReactNode;
  /** What a Dashboard without Widgets shows instead of the overview row and the board. */
  empty: ReactNode;
}

/**
 * The Dashboard read as a grid of cards (GLOSSARY: Dashboard Story, ADR-0009): an overview row
 * (the headline number, the month's insight, Recent transactions) in its own band, then the board,
 * each Widget's card at its place and size (ADR-0010). Edit mode draws the same page with its
 * own controls. Light only; values in CHF.
 *
 * Moving between the Story and Edit mode (ADR-0012), the header and the overview row stay in
 * place (`DashboardChrome`) while the board crossfades from one layout to the other. The board
 * is one element: its cards don't morph, since Edit mode's grid places them with transforms.
 * Only that move animates (`share`, the same name leaving one page and entering the other):
 * changes within a page, such as an edit or a card streaming in, swap in place. The names carry
 * the Dashboard's id, so opening another Dashboard shares none and swaps with no animation.
 */
export function DashboardOverview({
  dashboardId,
  dashboardName,
  subtitle,
  actions,
  isEmpty,
  overview,
  board,
  empty,
}: DashboardOverviewProps): ReactElement {
  return (
    <div className="flex flex-col gap-5">
      <DashboardChrome part="dashboard-header" dashboardId={dashboardId}>
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className={PAGE_TITLE_CLASS}>{dashboardName}</h1>
            <div className="mt-1 text-muted">{subtitle}</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </header>
      </DashboardChrome>
      {!isEmpty && (
        <DashboardChrome part="dashboard-overview" dashboardId={dashboardId}>
          <OverviewRow>{overview}</OverviewRow>
        </DashboardChrome>
      )}
      <ViewTransition
        name={dashboardTransitionName('dashboard-board', dashboardId)}
        share="auto"
        default="none"
      >
        {isEmpty ? empty : board}
      </ViewTransition>
    </div>
  );
}

/** The parts `DashboardChrome` holds still. */
export type DashboardChromePart = 'dashboard-tabs' | 'dashboard-header' | 'dashboard-overview';

/** Every part of a Dashboard page that moves between its Story and Edit mode. */
type DashboardPart = DashboardChromePart | 'dashboard-board';

/** A part's view-transition name: the same on the Dashboard's Story and Edit mode only. */
function dashboardTransitionName(part: DashboardPart, dashboardId: string): string {
  return `${part}-${dashboardId}`;
}

interface DashboardChromeProps {
  part: DashboardChromePart;
  /** The Dashboard shown: the part is shared only with the same Dashboard's other view. */
  dashboardId: string;
  /** One element: the part held still. */
  children: ReactNode;
}

/**
 * A part of the Dashboard page that the Story and Edit mode share, held still while the board
 * crossfades: its new look replaces the old at once, with no move and no fade (the
 * `dashboard-chrome` view-transition class in `globals.css`).
 */
export function DashboardChrome({
  part,
  dashboardId,
  children,
}: DashboardChromeProps): ReactElement {
  return (
    <ViewTransition
      name={dashboardTransitionName(part, dashboardId)}
      share="dashboard-chrome"
      default="none"
    >
      {children}
    </ViewTransition>
  );
}

/**
 * The overview row's band: its cards side by side from `md` up. Below it, one explicit column
 * (`grid-cols-1`, at most the page's width) rather than an implicit one, which would grow to its
 * widest card's text, a long Transaction name kept on one line, and scroll the page sideways.
 */
export function OverviewRow({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 lg:grid-cols-3">
      {children}
    </div>
  );
}

/** The overview row's cards, every card already loaded: net worth, insight, Recent transactions. */
export function OverviewCards({
  cards,
  trend,
  recent,
}: {
  /** In reading order. */
  cards: WidgetCardData[];
  /** The headline's Net worth trend, when it is net worth today. */
  trend: ChartSource | null;
  recent: RecentTransactionRow[];
}) {
  return (
    <>
      <NetWorthCard cards={cards} trend={trend} />
      <InsightCard cards={cards} />
      <RecentTransactionsCard recent={recent} />
    </>
  );
}
