'use client';

/**
 * PROTOTYPE, throwaway (see .claude/skills/prototype/UI.md).
 *
 * Question: what should a minimalist header + Period selector on Analytics look like?
 * Three variants of the page's header and Period control, switchable via `?variant=` on the
 * existing `/analytics` route (`current` is today's design, kept as the baseline). Every variant
 * reads the Period over the same GET form, keeping the Card pins and the variant itself.
 *
 *   A · One line      the title, then a quiet text dropdown at the right; dates on hover only
 *   B · Sentence      the title IS the selector: "Analytics over the last 12 months ▾"
 *   C · Segmented     a compact segmented row of the common presets, the rest under "More"
 */

import Form from 'next/form';
import Link from 'next/link';
import { useId, type ChangeEvent } from 'react';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { PrototypeSwitcher, type PrototypeVariant } from '@/components/prototype-switcher';
import {
  PERIOD_PRESETS,
  analyticsHref,
  cardPeriodsToParams,
  presetLabels,
  presetPeriod,
  type CardPeriods,
  type PeriodPreset,
} from '@/lib/analytics/period';
import { HiddenFields } from './hidden-fields';
import { PeriodControl } from './period-control';

export const HEADER_VARIANTS: readonly PrototypeVariant[] = [
  { key: 'current', name: 'Today’s design' },
  { key: 'A', name: 'One line' },
  { key: 'B', name: 'Sentence' },
  { key: 'C', name: 'Segmented' },
];

interface HeaderProps {
  variant: string;
  preset: PeriodPreset;
  /** "Last 12 months · 3 Dec 2025 – 2 Dec 2026" */
  phrase: string;
  /** "3 Dec 2025 – 2 Dec 2026" */
  dates: string;
  today: string;
  cardPeriods: CardPeriods;
}

/** The variant's own header, then the floating switcher. */
export function AnalyticsHeaderPrototype(props: HeaderProps) {
  const known = HEADER_VARIANTS.some((v) => v.key === props.variant);
  const variant = known ? props.variant : 'current';
  return (
    <>
      {variant === 'current' && <Current {...props} />}
      {variant === 'A' && <VariantA {...props} />}
      {variant === 'B' && <VariantB {...props} />}
      {variant === 'C' && <VariantC {...props} />}
      <PrototypeSwitcher variants={HEADER_VARIANTS} current={variant} />
    </>
  );
}

const submit = (event: ChangeEvent<HTMLSelectElement>) => event.currentTarget.form?.requestSubmit();

/** The form every variant shares: pins and the variant ride along. */
function PeriodForm({
  variant,
  cardPeriods,
  className,
  children,
}: {
  variant: string;
  cardPeriods: CardPeriods;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <Form action="/analytics" scroll={false} aria-label="Period" className={className}>
      {children}
      <HiddenFields params={cardPeriodsToParams(cardPeriods)} />
      <input type="hidden" name="variant" value={variant} />
    </Form>
  );
}

// current ---------------------------------------------------------------------------------------

function Current({ preset, phrase, today, cardPeriods }: HeaderProps) {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className={PAGE_TITLE_CLASS}>Analytics</h1>
        <p className="text-muted">Your finances over the Period you choose, up to today.</p>
      </header>
      <PeriodControl preset={preset} phrase={phrase} today={today} cardPeriods={cardPeriods} />
    </>
  );
}

// A · One line ----------------------------------------------------------------------------------

/**
 * One sticky row, nothing else: the title on the left, the preset as quiet text with a chevron on
 * the right (a native select laid invisibly over it). No subtitle, no "Period" label; the dates
 * are the select's tooltip and its accessible description.
 */
function VariantA({ variant, preset, dates, today, cardPeriods }: HeaderProps) {
  const id = useId();
  const labels = presetLabels(today);
  return (
    <PeriodForm
      variant={variant}
      cardPeriods={cardPeriods}
      className="sticky top-0 z-10 -mx-1 flex items-center justify-between gap-3 glass-paper px-1 py-2"
    >
      <h1 className={PAGE_TITLE_CLASS}>Analytics</h1>
      <label
        title={dates}
        className="relative inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-ink-soft hover:bg-sunken hover:text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-ink"
      >
        <span>{labels[preset]}</span>
        <Chevron />
        <select
          name="period"
          defaultValue={preset}
          onChange={submit}
          aria-label="Period"
          aria-describedby={`${id}-dates`}
          className="absolute inset-0 cursor-pointer opacity-0"
        >
          {PERIOD_PRESETS.map((value) => (
            <option key={value} value={value}>
              {labels[value]}
            </option>
          ))}
        </select>
        <span id={`${id}-dates`} className="sr-only">
          {dates}
        </span>
      </label>
    </PeriodForm>
  );
}

// B · Sentence ----------------------------------------------------------------------------------

/**
 * The heading reads as a sentence and its last words are the selector: "Analytics over the last
 * 12 months ▾", the Period underlined dotted in the accent. The dates sit under it in muted, the
 * only other line. Not sticky: the page reads top-down, the title says what it reads.
 */
function VariantB({ variant, preset, dates, today, cardPeriods }: HeaderProps) {
  const labels = presetLabels(today);
  const lower = (label: string) =>
    label === 'All time' || label.startsWith('Since ')
      ? label.charAt(0).toLowerCase() + label.slice(1)
      : `the ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
  const joiner =
    labels[preset] === 'All time' ? '' : labels[preset].startsWith('Since') ? '' : 'over ';
  return (
    <PeriodForm variant={variant} cardPeriods={cardPeriods} className="flex flex-col gap-1">
      <h1 className={PAGE_TITLE_CLASS}>
        Analytics <span className="text-muted">{joiner}</span>
        <label className="relative inline-flex items-baseline gap-1 text-accent-ink underline decoration-accent-ink/40 decoration-dotted decoration-2 underline-offset-[6px] hover:decoration-accent-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-ink">
          <span>{lower(labels[preset])}</span>
          <Chevron className="size-4 self-center" />
          <select
            name="period"
            defaultValue={preset}
            onChange={submit}
            aria-label="Period"
            className="absolute inset-0 cursor-pointer font-sans text-sm opacity-0"
          >
            {PERIOD_PRESETS.map((value) => (
              <option key={value} value={value}>
                {labels[value]}
              </option>
            ))}
          </select>
        </label>
      </h1>
      <p className="text-sm text-muted tabular-nums">{dates}</p>
    </PeriodForm>
  );
}

// C · Segmented ---------------------------------------------------------------------------------

/** The presets one tap away; the rest wait under "More". */
const QUICK: readonly { preset: PeriodPreset; short: string }[] = [
  { preset: 'rolling-30-days', short: '30D' },
  { preset: 'rolling-90-days', short: '90D' },
  { preset: 'year-to-date', short: 'YTD' },
  { preset: 'rolling-12-months', short: '12M' },
  { preset: 'all-time', short: 'All' },
];

/**
 * Title and dates stacked tight on the left, a segmented control on the right: five short links,
 * the chosen one a solid ink segment, then "More ▾" holding every other preset (named, and
 * highlighted, when one of those is chosen). Sticky, like today's control.
 */
function VariantC({ variant, preset, dates, today, cardPeriods }: HeaderProps) {
  const labels = presetLabels(today);
  const isQuick = QUICK.some((q) => q.preset === preset);
  const others = PERIOD_PRESETS.filter((p) => !QUICK.some((q) => q.preset === p));
  const href = (p: PeriodPreset) =>
    `${analyticsHref({ period: presetPeriod(p), cardPeriods })}&variant=${variant}`;
  const segment = 'rounded-md px-2.5 py-1 text-xs font-medium tabular-nums';

  return (
    <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-end justify-between gap-3 glass-paper px-1 py-2">
      <div className="flex items-baseline gap-3">
        <h1 className={PAGE_TITLE_CLASS}>Analytics</h1>
        <p className="text-xs text-muted tabular-nums">{dates}</p>
      </div>
      <nav
        aria-label="Period"
        className="flex items-center gap-0.5 rounded-lg border border-rule p-0.5"
      >
        {QUICK.map(({ preset: p, short }) => (
          <Link
            key={p}
            href={href(p)}
            scroll={false}
            aria-current={p === preset ? 'true' : undefined}
            title={labels[p]}
            className={`${segment} ${
              p === preset ? 'bg-ink text-on-ink' : 'text-ink-soft hover:bg-sunken hover:text-ink'
            }`}
          >
            {short}
          </Link>
        ))}
        <PeriodForm variant={variant} cardPeriods={cardPeriods} className="contents">
          <label
            className={`${segment} relative inline-flex items-center gap-1 has-focus-visible:outline-2 has-focus-visible:outline-accent-ink ${
              isQuick ? 'text-ink-soft hover:bg-sunken hover:text-ink' : 'bg-ink text-on-ink'
            }`}
          >
            <span>{isQuick ? 'More' : labels[preset]}</span>
            <Chevron className="size-3" />
            <select
              name="period"
              value={isQuick ? '' : preset}
              onChange={submit}
              aria-label="More Periods"
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              <option value="" disabled>
                More Periods
              </option>
              {others.map((value) => (
                <option key={value} value={value}>
                  {labels[value]}
                </option>
              ))}
            </select>
          </label>
        </PeriodForm>
      </nav>
    </div>
  );
}

// shared ----------------------------------------------------------------------------------------

function Chevron({ className = 'size-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden className={className}>
      <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
