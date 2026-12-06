'use client';

import { PeriodSegments } from '@/components/period-segments';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import {
  cardPeriodsToParams,
  DEFAULT_PERIOD,
  periodPageHref,
  presetLabel,
  presetPeriod,
  type CardPeriods,
  type PeriodPreset,
} from '@/lib/analytics/period';
import { HiddenFields } from './hidden-fields';
import { PERIOD_HEADER_CLASS } from './page-grid';

interface PeriodControlProps {
  /** The page's title, its one h1: the header carries it beside the control. */
  title: string;
  /** The page's Period preset: its segment is the chosen one. */
  preset: PeriodPreset;
  /** The Period's dates in words: "25 Aug – 22 Nov 2026". */
  dates: string;
  /** Today, which names the presets ("Since 2025"). */
  today: string;
  /** The Cards' pins, sent again as they are: changing the page's Period keeps every one. */
  cardPeriods: CardPeriods;
  /** The page it reads over its Period: Analytics by default, or Categories per interval. */
  action?: string;
  /**
   * The URL's `period` that names no preset, which the page fell back from (`unknownPeriod`): the
   * header says so, so a mistyped or outdated link is not read as the Period it meant.
   */
  unknownPeriod?: string | null;
}

/**
 * The header of a page read over a Period (GLOSSARY: Period, ADR-0016, ADR-0021, ADR-0025): the
 * page's title and the Period's dates on the left, and on the right the Period control, a
 * segmented control of the common presets as links (30D, 90D, YTD, 12M, All), then More, a
 * dropdown of every other preset that names the chosen one when it is one of them. Picking a
 * preset reads the page over it at once. The Cards' pins ride along, in each link and in the
 * dropdown's hidden fields, so a pinned Card keeps its own Period (GLOSSARY: Card Period). It
 * sticks to the top of the screen as the page scrolls, so the Period can change from anywhere.
 * Analytics and Categories per interval's page (no pins) use it.
 */
export function PeriodControl({
  title,
  preset,
  dates,
  today,
  cardPeriods,
  action = '/analytics',
  unknownPeriod = null,
}: PeriodControlProps) {
  const href = (value: PeriodPreset) =>
    periodPageHref(action, { period: presetPeriod(value), cardPeriods });

  return (
    <header data-testid="period-control" className={PERIOD_HEADER_CLASS}>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className={PAGE_TITLE_CLASS}>{title}</h1>
        <p className="text-xs text-muted tabular-nums" aria-live="polite">
          {dates}
        </p>
        <PinnedCount cardPeriods={cardPeriods} />
        {unknownPeriod && (
          <p role="status" className="max-w-full truncate text-xs text-warning">
            Unknown Period “{unknownPeriod}”: showing {presetLabel(DEFAULT_PERIOD.preset, today)}.
          </p>
        )}
      </div>
      <PeriodSegments action={action} label="Period" preset={preset} today={today} href={href}>
        <HiddenFields params={cardPeriodsToParams(cardPeriods)} />
      </PeriodSegments>
    </header>
  );
}

/** How many Cards keep their own Period (GLOSSARY: Card Period) when this one changes, if any. */
function PinnedCount({ cardPeriods }: { cardPeriods: CardPeriods }) {
  const count = Object.keys(cardPeriods).length;
  if (count === 0) return null;
  return (
    <p className="text-xs text-muted" data-testid="pinned-count">
      {count === 1 ? '1 Card keeps its' : `${count} Cards keep their`} own Period when this one
      changes.
    </p>
  );
}
