'use client';

import { TEXT_LINK_CLASS } from '@/components/surface';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PeriodSegments } from '@/components/period-segments';
import { PageHeader } from '@/components/page-header';
import { PeriodDates } from '@/components/period-dates';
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
  /** The page it reads over its Period: Analytics by default. */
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
 * Analytics, Categories per interval and Financial health (the last two with no pins) use it.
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
    <PageHeader
      isSticky
      title={title}
      context={<PeriodDates dates={dates} presetDates={presetDates} />}
      notes={
        <>
          <PinnedCount cardPeriods={cardPeriods} unpinnedHref={href(preset, NO_PINS)} />
          {unknownPeriod && (
            <p role="status" className="max-w-full truncate text-warning">
              Unknown Period “{unknownPeriod}”: showing {presetLabel(DEFAULT_PERIOD.preset, today)}.
            </p>
          )}
          {unknownCardPeriods.map(({ name, slug }) => (
            <p key={name} role="status" className="max-w-full truncate text-warning">
              Unknown Period “{slug}” for {name}: it follows the page&apos;s.
            </p>
          ))}
        </>
      }
      secondary={beside}
      period={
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
      }
    />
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
      <Link href={unpinnedHref} scroll={false} className={`touch-target ${TEXT_LINK_CLASS}`}>
        Unpin {count === 1 ? 'it' : 'all'}
      </Link>
    </p>
  );
}
