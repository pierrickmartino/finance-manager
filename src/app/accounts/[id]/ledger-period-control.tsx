'use client';

import Form from 'next/form';
import Link from 'next/link';
import type { ChangeEvent } from 'react';
import { SEGMENT_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import {
  isQuickPeriodPreset,
  presetLabels,
  presetShortLabel,
  type PeriodPreset,
} from '@/lib/analytics/period';

interface LedgerPeriodControlProps {
  accountId: string;
  /** The Ledger's Period preset: its segment is the chosen one. */
  preset: PeriodPreset;
  /** The presets offered for this Account, in the presets' order. */
  presets: readonly PeriodPreset[];
  /** Today, which names the presets ("Since 2025"). */
  today: string;
}

/**
 * The Ledger's Period control (ADR-0021, ADR-0025): the offered common presets as segments (30D,
 * 90D, YTD, 12M, All), then More, a dropdown of the other offered ones. The choice is kept in the
 * Account page's own `period` parameter, apart from Analytics' Period.
 */
export function LedgerPeriodControl({
  accountId,
  preset,
  presets,
  today,
}: LedgerPeriodControlProps) {
  const labels = presetLabels(today);
  const quick = presets.filter(isQuickPeriodPreset);
  const more = presets.filter((value) => !isQuickPeriodPreset(value));
  const isMoreChosen = !isQuickPeriodPreset(preset);
  const onChange = (event: ChangeEvent<HTMLSelectElement>) =>
    event.currentTarget.form?.requestSubmit();

  return (
    <Form
      action={accountHref(accountId)}
      scroll={false}
      aria-label="Ledger Period"
      className={SEGMENTED_CONTROL_CLASS}
    >
      {quick.map((value) => (
        <Link
          key={value}
          href={accountHref(accountId, { period: value })}
          scroll={false}
          aria-current={value === preset ? 'true' : undefined}
          title={labels[value]}
          aria-label={`${presetShortLabel(value)}, ${labels[value]}`}
          className={SEGMENT_CLASS[value === preset ? 'on' : 'off']}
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
            className="absolute inset-0 w-full cursor-pointer appearance-none opacity-0"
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
    </Form>
  );
}
