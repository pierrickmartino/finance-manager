'use client';

import Link from 'next/link';
import type { MouseEvent } from 'react';
import { isPlainClick } from '@/components/period-segments';
import { SEGMENT_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import {
  categoriesPerIntervalHref,
  INTERVAL_GRAINS,
  type IntervalGrain,
  type PresetPeriod,
} from '@/lib/analytics/period';
import { usePeriodPending } from '../period-pending';

const LABELS: Record<IntervalGrain, string> = { month: 'Month', quarter: 'Quarter', year: 'Year' };

interface IntervalSegmentsProps {
  period: PresetPeriod;
  /** The Interval the table is split by now: the one chosen, or the one the Period gives. */
  grain: IntervalGrain;
  /** The Intervals the Period may be split by, each giving two or more (ADR-0039). */
  offered: readonly IntervalGrain[];
  /** PROTOTYPE: the redesign shown, kept as the Interval changes. */
  variant?: string | null;
}

/**
 * Which Interval Categories per interval splits its Period by (GLOSSARY: Interval): a segmented
 * control of links, Month, Quarter and Year as the Period offers them, the one in use chosen;
 * nothing when it offers only one. Picking one keeps it in the
 * URL (`interval`), so it holds across a Period change and a Drill-down's way back; the table is
 * read again as a Period change is, the old figures dimmed meanwhile (ADR-0035).
 */
export function IntervalSegments({ period, grain, offered, variant }: IntervalSegmentsProps) {
  const pending = usePeriodPending();
  if (offered.length < 2) return null;
  return (
    <nav aria-label="Interval" className={SEGMENTED_CONTROL_CLASS}>
      {INTERVAL_GRAINS.filter((value) => offered.includes(value)).map((value) => {
        const plainHref = categoriesPerIntervalHref(period, value);
        const href = variant
          ? `${plainHref}${plainHref.includes('?') ? '&' : '?'}variant=${variant}`
          : plainHref;
        const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
          if (!pending || !isPlainClick(event)) return;
          event.preventDefault();
          if (value !== grain) pending.go(href, period.preset);
        };
        return (
          <Link
            key={value}
            href={href}
            scroll={false}
            onClick={onClick}
            aria-current={value === grain ? 'true' : undefined}
            className={`touch-target ${SEGMENT_CLASS[value === grain ? 'on' : 'off']}`}
          >
            {LABELS[value]}
          </Link>
        );
      })}
    </nav>
  );
}
