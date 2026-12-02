'use client';

import Form from 'next/form';
import Link from 'next/link';
import type { ChangeEvent } from 'react';
import { PAGE_TITLE_CLASS, SEGMENT_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import {
  MORE_PERIOD_PRESETS,
  QUICK_PERIOD_PRESETS,
  cardPeriodsToParams,
  isQuickPeriodPreset,
  periodPageHref,
  presetLabels,
  presetPeriod,
  presetShortLabel,
  type CardPeriods,
  type PeriodPreset,
} from '@/lib/analytics/period';
import { HiddenFields } from './hidden-fields';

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
}: PeriodControlProps) {
  const labels = presetLabels(today);
  const isMoreChosen = !isQuickPeriodPreset(preset);
  const href = (value: PeriodPreset) =>
    periodPageHref(action, { period: presetPeriod(value), cardPeriods });
  const onChange = (event: ChangeEvent<HTMLSelectElement>) =>
    event.currentTarget.form?.requestSubmit();

  return (
    <header
      data-testid="period-control"
      className="sticky top-0 z-10 -mx-1 flex flex-wrap items-end justify-between gap-x-3 gap-y-2 glass-paper px-1 py-2"
    >
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h1 className={PAGE_TITLE_CLASS}>{title}</h1>
        <p className="text-xs text-muted tabular-nums" aria-live="polite">
          {dates}
        </p>
      </div>
      <Form action={action} scroll={false} aria-label="Period" className={SEGMENTED_CONTROL_CLASS}>
        {QUICK_PERIOD_PRESETS.map((value) => (
          <Link
            key={value}
            href={href(value)}
            scroll={false}
            aria-current={value === preset ? 'true' : undefined}
            title={labels[value]}
            aria-label={`${presetShortLabel(value)}, ${labels[value]}`}
            className={SEGMENT_CLASS[value === preset ? 'on' : 'off']}
          >
            {presetShortLabel(value)}
          </Link>
        ))}
        {/* One segment: its words and chevron, the native dropdown laid invisibly over them. */}
        <label className={SEGMENT_CLASS[isMoreChosen ? 'on' : 'off']}>
          <span aria-hidden>{isMoreChosen ? labels[preset] : 'More'}</span>
          <svg viewBox="0 0 16 16" fill="none" aria-hidden className="size-3">
            <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <select
            name="period"
            defaultValue={isMoreChosen ? preset : ''}
            onChange={onChange}
            aria-label="More Periods"
            className="absolute inset-0 w-full cursor-pointer appearance-none opacity-0"
          >
            <option value="" disabled>
              More Periods
            </option>
            {MORE_PERIOD_PRESETS.map((value) => (
              <option key={value} value={value}>
                {labels[value]}
              </option>
            ))}
          </select>
        </label>
        <HiddenFields params={cardPeriodsToParams(cardPeriods)} />
      </Form>
    </header>
  );
}
