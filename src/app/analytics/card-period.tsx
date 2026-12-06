'use client';

import Form from 'next/form';
import { useId, useState, type ChangeEvent } from 'react';
import { flushSync } from 'react-dom';
import { Icon } from '@/components/app-shell/icon';
import { CARD_PERIOD_PICKER_CLASS } from '@/components/surface';
import {
  isPeriodPreset,
  PERIOD_PRESETS,
  periodLabel,
  periodToParams,
  presetLabels,
  withCardPeriod,
  type AnalyticsPage,
  type PeriodPreset,
  type PinnableSection,
} from '@/lib/analytics/period';
import { HiddenFields } from './hidden-fields';

interface CardPeriodProps {
  /** The Card's name, which names its dropdown: "Period for Spending by Category". */
  name: string;
  section: PinnableSection;
  /** The page the Card sits on: its Period and every Card's pin, all kept on a pick. */
  page: AnalyticsPage;
  /** The preset the Card is pinned to; null when it follows the page's Period. */
  pinned: PeriodPreset | null;
  /** Today, which names the presets ("Since 2025"). */
  today: string;
}

/** The dropdown's option for following the page's Period: the `null` choice. */
const SAME_AS_PAGE = '';

/** What pinning means, by state: the chip's tooltip and its dropdown's description. */
const CARD_PERIOD_HINT = {
  pinned:
    "Pinned: this Card keeps its own Period when the page's changes. Pick Same as page to follow it again.",
  following: "Follows the page's Period. Pick a preset to pin this Card to its own.",
} as const;

/**
 * A pinnable Card's Period (GLOSSARY: Card Period, ADR-0018): a compact trigger beside its title,
 * a chip naming its preset in the accent when pinned (the mark), a quiet calendar icon when it
 * follows the page, with the dropdown of "Same as page (the page's Period)" and the Period
 * presets laid invisibly over it; its hint shows on hover (its title) and, as a plate under it,
 * on keyboard focus. Picking reads Analytics again with this Card's parameter set,
 * or removed for "Same as page", keeping the page's Period and every other pin: a GET form of hidden fields,
 * as the Period control is.
 */
export function CardPeriod({ name, section, page, pinned, today }: CardPeriodProps) {
  const id = useId();
  const [choice, setChoice] = useState<PeriodPreset | null>(pinned);
  const labels = presetLabels(today);
  const pageWithoutThisPin = periodToParams({
    period: page.period,
    cardPeriods: withCardPeriod(page.cardPeriods, section, null),
  });
  const onChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const { value, form } = event.currentTarget;
    // Rendered before submitting, so "Same as page" sends no parameter for this Card.
    flushSync(() => setChoice(isPeriodPreset(value) ? value : null));
    form?.requestSubmit();
  };

  const state = choice ? 'pinned' : 'following';

  return (
    <Form
      action="/analytics"
      scroll={false}
      className="flex min-w-0 items-center"
      data-testid="card-period"
    >
      <HiddenFields params={pageWithoutThisPin} />
      <div
        className={`${CARD_PERIOD_PICKER_CLASS[state]} group/period`}
        title={CARD_PERIOD_HINT[state]}
      >
        {choice ? (
          <>
            <span className="truncate" data-testid="card-period-mark">
              <span className="sr-only">Pinned to </span>
              {labels[choice]}
            </span>
            <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-3 shrink-0">
              <path
                d="M4 6l4 4 4-4"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </>
        ) : (
          <Icon name="calendar" className="size-4" />
        )}
        <label htmlFor={`${id}-period`} className="sr-only">
          Period for {name}
        </label>
        <span id={`${id}-hint`} className="sr-only">
          {CARD_PERIOD_HINT[state]}
        </span>
        {/*
          The same hint for a sighted keyboard user, who gets no hover title: shown while the
          dropdown has keyboard focus, under the trigger, so the quiet icon explains itself.
        */}
        <span
          aria-hidden
          className="pointer-events-none absolute top-full right-0 z-20 mt-2 hidden w-60 rounded-lg border border-rule bg-surface px-3 py-2 text-left text-xs font-normal whitespace-normal text-ink-soft shadow-lg group-has-focus-visible/period:block"
        >
          {CARD_PERIOD_HINT[state]}
        </span>
        <select
          id={`${id}-period`}
          aria-describedby={`${id}-hint`}
          name={choice === null ? undefined : section}
          value={choice ?? SAME_AS_PAGE}
          onChange={onChange}
          className="absolute inset-0 w-full cursor-pointer appearance-none opacity-0 pointer-coarse:-inset-2 pointer-coarse:w-auto"
        >
          <option value={SAME_AS_PAGE}>Same as page ({periodLabel(page.period, today)})</option>
          {PERIOD_PRESETS.map((preset) => (
            <option key={preset} value={preset}>
              {labels[preset]}
            </option>
          ))}
        </select>
      </div>
    </Form>
  );
}
