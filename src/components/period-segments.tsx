'use client';

import Form from 'next/form';
import Link from 'next/link';
import type { ChangeEvent, ReactElement, ReactNode } from 'react';
import { SEGMENT_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import {
  PERIOD_PRESETS,
  isQuickPeriodPreset,
  presetLabels,
  presetShortLabel,
  type PeriodPreset,
} from '@/lib/analytics/period';

interface PeriodSegmentsProps {
  /** The page the dropdown submits to, with `period` and the hidden fields. */
  action: string;
  /** The form's accessible name: "Period", "Ledger Period". */
  label: string;
  /** The chosen preset: its segment, or the dropdown naming it, is on. */
  preset: PeriodPreset;
  /** The presets offered, in the presets' order: every one by default. */
  presets?: readonly PeriodPreset[];
  /** Today, which names the presets ("Since 2025"). */
  today: string;
  /** The page read over a preset: each segment's link. */
  href: (preset: PeriodPreset) => string;
  /** Hidden fields the dropdown sends along, so a choice there keeps what the links keep. */
  children?: ReactNode;
}

/**
 * The Period control (ADR-0021, ADR-0025): the offered common presets as segment links (30D,
 * 90D, YTD, 12M, All), then More, a dropdown of the other offered ones that names the chosen one
 * when it is one of them. Picking a preset reads the page over it at once. Each page builds its
 * own links (`href`, `action`), so its URL keeps what it needs.
 */
export function PeriodSegments({
  action,
  label,
  preset,
  presets = PERIOD_PRESETS,
  today,
  href,
  children,
}: PeriodSegmentsProps): ReactElement {
  const labels = presetLabels(today);
  const quick = presets.filter(isQuickPeriodPreset);
  const more = presets.filter((value) => !isQuickPeriodPreset(value));
  const isMoreChosen = !isQuickPeriodPreset(preset);
  const onChange = (event: ChangeEvent<HTMLSelectElement>) =>
    event.currentTarget.form?.requestSubmit();

  return (
    <Form action={action} scroll={false} aria-label={label} className={SEGMENTED_CONTROL_CLASS}>
      {quick.map((value) => (
        <Link
          key={value}
          href={href(value)}
          scroll={false}
          aria-current={value === preset ? 'true' : undefined}
          title={labels[value]}
          aria-label={`${presetShortLabel(value)}, ${labels[value]}`}
          className={`touch-target ${SEGMENT_CLASS[value === preset ? 'on' : 'off']}`}
        >
          {presetShortLabel(value)}
        </Link>
      ))}
      {more.length > 0 && (
        // One segment: its words and chevron, the native dropdown laid invisibly over them.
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
            className="absolute inset-0 w-full cursor-pointer appearance-none opacity-0 pointer-coarse:-inset-y-2.5"
          >
            <option value="" disabled>
              More Periods
            </option>
            {more.map((value) => (
              <option key={value} value={value}>
                {labels[value]}
              </option>
            ))}
          </select>
        </label>
      )}
      {children}
    </Form>
  );
}
