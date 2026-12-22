'use client';

import Form from 'next/form';
import Link from 'next/link';
import {
  useEffect,
  type ChangeEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { keyPressOf } from '@/lib/list-step-keys';
import { SEGMENT_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import {
  PERIOD_PRESETS,
  isPeriodPreset,
  isQuickPeriodPreset,
  presetLabels,
  presetShortLabel,
  quickPresetForKey,
  shortcutForPreset,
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
  /**
   * Reads the page over a picked preset in place of a plain navigation, so the page can show
   * itself pending meanwhile (Analytics' `PeriodPendingProvider`); absent, the segments are links.
   */
  onNavigate?: (href: string, preset: PeriodPreset) => void;
  /** The preset being read, shown as chosen until it arrives; null when none is. */
  pendingPreset?: PeriodPreset | null;
}

/** A click the page may take over: the main button, with no key that asks for a new tab. */
export const isPlainClick = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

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
  onNavigate,
  pendingPreset = null,
}: PeriodSegmentsProps): ReactElement {
  const labels = presetLabels(today);
  const quick = presets.filter(isQuickPeriodPreset);
  const more = presets.filter((value) => !isQuickPeriodPreset(value));
  // The picked preset shows as chosen at once, while the page is read over it.
  const chosen = pendingPreset ?? preset;
  const isMoreChosen = !isQuickPeriodPreset(chosen);
  const onChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const { form, value } = event.currentTarget;
    if (!form) return;
    if (!onNavigate || !isPeriodPreset(value)) {
      form.requestSubmit();
      return;
    }
    // What the form would send: the preset and its hidden fields (the Cards' pins).
    const params = new URLSearchParams();
    for (const [name, field] of new FormData(form)) params.append(name, String(field));
    onNavigate(`${action}?${params}`, value);
  };
  const onClick = (value: PeriodPreset) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!onNavigate || !isPlainClick(event)) return;
    event.preventDefault();
    if (value !== chosen) onNavigate(href(value), value);
  };

  // Where the page reads a pick itself (`onNavigate`), 1 to 5 pick the quick presets (ADR-0035).
  useEffect(() => {
    if (!onNavigate) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      // Keys pressed in a drawer or dialog over the page are its own.
      if (event.target instanceof Element && event.target.closest('dialog, [role="dialog"]'))
        return;
      const value = quickPresetForKey(keyPressOf(event));
      if (!value || !presets.includes(value)) return;
      event.preventDefault();
      if (value !== chosen) onNavigate?.(href(value), value);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onNavigate, presets, chosen, href]);
  const shortcutOf = (value: PeriodPreset) => (onNavigate ? shortcutForPreset(value) : null);

  return (
    <Form action={action} scroll={false} aria-label={label} className={SEGMENTED_CONTROL_CLASS}>
      {quick.map((value) => (
        <Link
          key={value}
          href={href(value)}
          scroll={false}
          onClick={onClick(value)}
          aria-current={value === chosen ? 'true' : undefined}
          aria-busy={value === pendingPreset || undefined}
          title={shortcutOf(value) ? `${labels[value]} (${shortcutOf(value)})` : labels[value]}
          aria-keyshortcuts={shortcutOf(value) ?? undefined}
          aria-label={`${presetShortLabel(value)}, ${labels[value]}`}
          className={`touch-target ${SEGMENT_CLASS[value === chosen ? 'on' : 'off']}`}
        >
          {presetShortLabel(value)}
        </Link>
      ))}
      {more.length > 0 && (
        // One segment: its words and chevron, the native dropdown laid invisibly over them.
        <label className={SEGMENT_CLASS[isMoreChosen ? 'on' : 'off']}>
          <span aria-hidden>{isMoreChosen ? labels[chosen] : 'More'}</span>
          <svg viewBox="0 0 16 16" fill="none" aria-hidden className="size-3">
            <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <select
            name="period"
            value={isMoreChosen ? chosen : ''}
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
