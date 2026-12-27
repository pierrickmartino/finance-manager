import type { ReactNode } from 'react';
import { PAGE_TITLE_CLASS } from './surface';

interface PageHeaderProps {
  /** The page's name: its one h1. */
  title: ReactNode;
  /** The way back, above the title: only where the trail can't return to the page as it stood. */
  back?: ReactNode;
  /** One quiet line beside the title: a Period's dates, a count, what the item belongs to. */
  context?: ReactNode;
  /** What the page has to say of its own state, after the context: a pin, a warning, a badge. */
  notes?: ReactNode;
  /** The page's other actions, first on the right (Import a file, Edit, Apply all Rules). */
  secondary?: ReactNode;
  /** The page's Period control, or the date it reads on: always left of the main action. */
  period?: ReactNode;
  /** The page's main action, last on the right: its Add button. */
  primary?: ReactNode;
  /** Kept under the app bar as the page scrolls, so its Period can change from anywhere. */
  isSticky?: boolean;
  /** Drawn while the page loads: the page's own header takes its place. */
  isLoading?: boolean;
}

const HEADER_CLASS = 'flex flex-col gap-1 pt-2';
/** On the page's own fill, a little past its sides, so nothing shows beside it as it scrolls under. */
const STICKY_CLASS = 'sticky top-(--bar-height) z-10 -mx-1 -mb-2 bg-paper px-1 pb-2';
/** A phone's rows: the title with the actions, then the context, then the Period. */
const ROW_CLASS =
  'grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-x-2 gap-y-2 sm:flex sm:flex-wrap sm:justify-between sm:gap-x-3';
const TITLE_CLASS = 'flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 sm:grow sm:basis-72';

/**
 * The head of every page (docs/design-system.md, The page header): its title with one line of
 * context beside it, and on the right its actions, always in one order: the secondary action, the
 * Period, the main action. A page fills the slots and lays out nothing itself, so the title, the
 * Period and the main action stand in one place across the app.
 */
export function PageHeader({
  title,
  back,
  context,
  notes,
  secondary,
  period,
  primary,
  isSticky = false,
  isLoading = false,
}: PageHeaderProps) {
  // Beside a main action a phone has no room for the context: it takes a row of its own.
  const hasOwnContextRow = Boolean(primary);
  const wide = primary && secondary ? '' : 'max-sm:col-span-2';
  return (
    <header
      data-testid={isLoading ? 'page-header-loading' : 'page-header'}
      data-sticky-header={isSticky || undefined}
      className={`${HEADER_CLASS} ${isSticky ? STICKY_CLASS : ''}`}
    >
      {back && <div className="flex">{back}</div>}
      <div className={ROW_CLASS}>
        <div className={`${TITLE_CLASS} ${hasOwnContextRow ? 'max-sm:contents' : ''}`}>
          <h1 className={`${PAGE_TITLE_CLASS} min-w-0 break-words max-sm:order-1`}>{title}</h1>
          {(context || notes) && (
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs text-muted max-sm:order-3 max-sm:col-span-3">
              {context}
              {notes}
            </div>
          )}
        </div>
        <div className="contents sm:flex sm:max-w-full sm:flex-wrap sm:items-center sm:justify-end sm:gap-2">
          {secondary && <div className={`flex gap-2 max-sm:order-2 ${wide}`}>{secondary}</div>}
          {period && (
            <div className="flex max-w-full min-w-0 max-sm:order-4 max-sm:col-span-3">{period}</div>
          )}
          {primary && <div className={`flex max-sm:order-2 ${wide}`}>{primary}</div>}
        </div>
      </div>
    </header>
  );
}
