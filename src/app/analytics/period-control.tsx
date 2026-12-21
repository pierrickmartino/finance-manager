'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { PeriodSegments } from '@/components/period-segments';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import {
  cardPeriodsToParams,
  DEFAULT_PERIOD,
  NO_PINS,
  periodPageHref,
  presetLabel,
  presetPeriod,
  type CardPeriods,
  type PeriodPreset,
} from '@/lib/analytics/period';
import { HiddenFields } from './hidden-fields';
import { usePeriodPending } from './period-pending';
import { PERIOD_HEADER_CLASS } from './page-grid';

/** No other parameter to keep. */
const NO_PARAMS: Record<string, string> = {};

const NO_UNKNOWN: readonly { name: string; slug: string }[] = [];

interface PeriodControlProps {
  /** The page's title, its one h1: the header carries it beside the control. */
  title: string;
  /** The page's Period preset: its segment is the chosen one. */
  preset: PeriodPreset;
  /** The Period's dates in words: "25 Aug – 22 Nov 2026". */
  dates: string;
  /** Each preset's dates in words: said at once for a preset picked, while its page is read. */
  presetDates: Record<PeriodPreset, string>;
  /** Today, which names the presets ("Since 2025"). */
  today: string;
  /** The Cards' pins, sent again as they are: changing the page's Period keeps every one. */
  cardPeriods: CardPeriods;
  /** The page it reads over its Period: Analytics by default, or Categories per interval. */
  action?: string;
  /**
   * The page's other parameters, kept as they are when its Period changes: Categories per
   * interval's chosen Interval. A plain record: it comes from the server page.
   */
  keptParams?: Record<string, string>;
  /**
   * The URL's `period` that names no preset, which the page fell back from (`unknownPeriod`): the
   * header says so, so a mistyped or outdated link is not read as the Period it meant.
   */
  unknownPeriod?: string | null;
  /** The Cards' pins that name no preset, by Card name: each follows the page's Period instead. */
  unknownCardPeriods?: readonly { name: string; slug: string }[];
  /**
   * What sits beside the Period control, before it: Analytics' Critique prompt button, which reads
   * the same Period. Outside the control's form, so it never submits it.
   */
  beside?: ReactNode;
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
  presetDates,
  today,
  cardPeriods,
  action = '/analytics',
  unknownPeriod = null,
  unknownCardPeriods = NO_UNKNOWN,
  keptParams = NO_PARAMS,
  beside,
}: PeriodControlProps) {
  const pending = usePeriodPending();
  const keptSearch = new URLSearchParams(keptParams);
  const kept = keptSearch.size === 0 ? '' : `&${keptSearch}`;
  const href = (value: PeriodPreset, pins: CardPeriods = cardPeriods) =>
    `${periodPageHref(action, { period: presetPeriod(value), cardPeriods: pins })}${kept}`;

  return (
    <header data-testid="period-control" data-sticky-header className={PERIOD_HEADER_CLASS}>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className={PAGE_TITLE_CLASS}>{title}</h1>
        {/* The picked preset's dates at once, never the old Period's beside the new choice. */}
        <p className="text-xs text-muted tabular-nums" aria-live="polite">
          {pending?.pendingPreset ? presetDates[pending.pendingPreset] : dates}
        </p>
        <PinnedCount cardPeriods={cardPeriods} unpinnedHref={href(preset, NO_PINS)} />
        {unknownPeriod && (
          <p role="status" className="max-w-full truncate text-xs text-warning">
            Unknown Period “{unknownPeriod}”: showing {presetLabel(DEFAULT_PERIOD.preset, today)}.
          </p>
        )}
        {unknownCardPeriods.map(({ name, slug }) => (
          <p key={name} role="status" className="max-w-full truncate text-xs text-warning">
            Unknown Period “{slug}” for {name}: it follows the page&apos;s.
          </p>
        ))}
      </div>
      {/* On a phone what sits beside goes up next to the title, so the header keeps two rows. */}
      <div className="flex max-w-full flex-wrap items-center justify-end gap-2 max-sm:contents">
        {beside}
        <PeriodSegments
          action={action}
          label="Period"
          preset={preset}
          today={today}
          href={href}
          onNavigate={pending?.go}
          pendingPreset={pending?.pendingPreset}
        >
          <HiddenFields
            params={new URLSearchParams([...cardPeriodsToParams(cardPeriods), ...keptSearch])}
          />
        </PeriodSegments>
      </div>
    </header>
  );
}

/**
 * How many Cards keep their own Period (GLOSSARY: Card Period) when this one changes, if any,
 * and a way to set every one back to the page's at once (`unpinnedHref`: this page, no pins).
 */
function PinnedCount({
  cardPeriods,
  unpinnedHref,
}: {
  cardPeriods: CardPeriods;
  unpinnedHref: string;
}) {
  const count = Object.keys(cardPeriods).length;
  if (count === 0) return null;
  return (
    <p className="text-xs text-muted" data-testid="pinned-count">
      {count === 1 ? '1 Card keeps its' : `${count} Cards keep their`} own Period when this one
      changes.{' '}
      <Link href={unpinnedHref} scroll={false} className="touch-target text-ink-soft underline">
        Unpin {count === 1 ? 'it' : 'all'}
      </Link>
    </p>
  );
}
