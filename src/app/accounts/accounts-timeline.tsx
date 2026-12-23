'use client';

import { animate, MotionConfig, useReducedMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { CHART_PALETTE } from '@/components/chart-palette';
import { useFormatter } from '@/components/formatter-provider';
import { RollingAmount } from '@/components/rolling-amount';
import { SignedChange } from '@/components/signed-change';
import {
  KEY_FIGURE_AMOUNT_CLASS,
  LINK_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@/components/surface';
import type { AccountKind } from '@/lib/accounts/kinds';
import { BASE_CURRENCY } from '@/lib/currency';
import Link from 'next/link';
import { AccountGroups } from './account-groups';
import { BalanceFilters, useIsPagePending, usePendingGo } from './accounts-pending';
import {
  groupLines,
  indexOfDate,
  isLeftOut,
  totalOn,
  yearBefore,
  type LineGroup,
  type Timeline,
  type TimelineLine,
} from './timeline';
import { TimelineChart, type Handle } from './timeline-chart';
import { filtersHref } from './view';

/** Quick enough to follow a drag, settling without a bounce. */
const SPRING = { type: 'spring', stiffness: 300, damping: 34 } as const;
const STILL = { duration: 0 } as const;
const REPLAY_SECONDS_PER_DATE = 0.14;
/** The browser limits how often the URL may be written: once a drag rests is enough. */
const URL_DELAY_MS = 250;

/** A group's colour on the chart and beside its name; those past the palette share `muted`. */
export type GroupColor = (group: LineGroup) => string;

interface AccountsTimelineProps {
  timeline: Timeline;
  /** The page's date, on the playhead. */
  date: string;
  /** The date it is compared with. */
  since: string;
  /** The raw `?date=`, so a new request moves the playhead even when it reads as the same day. */
  requestedDate: string;
  kind: AccountKind | null;
  /** "Net worth", or the total of the kind the page is narrowed to. */
  label: string;
  /** What the total sums, said under it; null for a kind's total. */
  note: string | null;
  /** The Account just created, marked in the list. */
  markedAccount: string | undefined;
  /** Under the total: the Pension page's link, saying "today" on another date. */
  pensionLine: { today: ReactNode; otherDate: ReactNode };
  rateStatus: ReactNode;
}

/**
 * The Accounts page read by time (ADR-0053): the total, its history with the date on a playhead
 * and the date it is compared with, and every line's balance on that date. Moving either handle
 * needs no request; the URL follows once it rests, so a reload or the way back finds the same days.
 */
export function AccountsTimeline(props: AccountsTimelineProps) {
  const { timeline, kind, label, note, markedAccount } = props;
  const { dates, lines } = timeline;
  const today = dates.at(-1)!;
  const isReduced = useReducedMotion();
  const go = usePendingGo();
  const { to, from, setTo, setFrom } = usePickedDates(props);
  const [solo, setSolo] = useState<string | null>(null);
  const [isLive, setIsLive] = useState(false);
  const onReach = () => setIsLive(true);
  const toIndex = indexOfDate(dates, to);
  const fromIndex = Math.min(indexOfDate(dates, from), toIndex);

  const move = (handle: Handle, index: number) => {
    // The handles never cross, so the comparison always runs forwards.
    if (handle === 'to') setTo(dates[Math.min(dates.length - 1, Math.max(index, fromIndex))]!);
    else setFrom(dates[Math.max(0, Math.min(index, toIndex))]!);
  };
  const replay = useReplay(fromIndex, dates.length - 1, (index) => setTo(dates[index]!));
  const onMove = (handle: Handle, index: number) => {
    replay.stop();
    move(handle, index);
  };
  /**
   * A date the timeline holds is there already; any other is read from the server. The compared
   * date stays when it was picked; else, and on the way back to today, it is a year before again.
   */
  const showDate = (date: string) => {
    replay.stop();
    const isPicked = sinceParam(dates, from, to) !== '';
    if (!dates.includes(date)) {
      const kept = isPicked && from < date ? from : '';
      go?.(filtersHref({ date, since: kept, kind: kind ?? '' }, today));
      return;
    }
    setTo(date);
    if (!isPicked || date === today || date <= from) {
      setFrom(dates[indexOfDate(dates, yearBefore(date))]!);
    }
  };

  const groups = groupLines(lines);
  const colorOf: GroupColor = (group) =>
    CHART_PALETTE.series[groups.findIndex(({ name }) => name === group.name)] ?? CHART_PALETTE.text;
  const soloGroup = groups.find((group) => group.name === solo);
  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <div className="flex flex-col gap-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Total
              label={soloGroup?.name ?? label}
              lines={soloGroup?.lines ?? lines}
              dates={dates}
              from={fromIndex}
              to={toIndex}
              note={soloGroup ? null : note}
            />
            {to === today ? props.pensionLine.today : props.pensionLine.otherDate}
            {props.rateStatus}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {soloGroup && (
              <button
                type="button"
                onClick={() => setSolo(null)}
                className={`touch-target ${LINK_BUTTON_CLASS} text-sm`}
              >
                Show every Bank
              </button>
            )}
            <BalanceFilters
              date={to}
              since={sinceParam(dates, from, to)}
              kind={kind}
              today={today}
              onShowDate={showDate}
            />
            <button
              type="button"
              onClick={replay.toggle}
              onPointerEnter={onReach}
              onFocus={onReach}
              className={`touch-target motion-reduce:hidden ${SECONDARY_BUTTON_CLASS}`}
            >
              {replay.isPlaying ? 'Stop' : 'Replay'}
            </button>
          </div>
        </header>
        <TimelineChart
          dates={dates}
          groups={groups}
          colorOf={colorOf}
          solo={soloGroup?.name ?? null}
          from={fromIndex}
          to={toIndex}
          onMove={onMove}
          onReach={onReach}
        />
        <AccountGroups
          groups={groups}
          colorOf={colorOf}
          solo={soloGroup?.name ?? null}
          onSolo={(name) => setSolo(solo === name ? null : name)}
          dates={dates}
          from={fromIndex}
          to={toIndex}
          markedAccount={markedAccount}
          isLive={isLive}
        />
      </div>
    </MotionConfig>
  );
}

/** The `?since=` to write: none for the day a date is compared with anyway. */
function sinceParam(dates: readonly string[], from: string, to: string): string {
  return from === dates[indexOfDate(dates, yearBefore(to))] ? '' : from;
}

/** The two picked dates, reset when the server answers with others and written to the URL. */
function usePickedDates({ timeline, date, since, requestedDate }: AccountsTimelineProps) {
  const { dates } = timeline;
  const today = dates.at(-1)!;
  const asked = `${requestedDate}|${date}|${since}`;
  const [answered, setAnswered] = useState(asked);
  const [to, setTo] = useState(date);
  const [from, setFrom] = useState(since);
  if (answered !== asked) {
    setAnswered(asked);
    setTo(date);
    setFrom(since);
  }

  const sinceValue = sinceParam(dates, from, to);
  const dateValue = to === today ? '' : to;
  const picked = `${dateValue}|${sinceValue}`;
  // The URL already says what the page loaded with, even a date it could not read.
  const written = useRef(picked);
  const isPagePending = useIsPagePending();
  // A layout effect, and none while a page is on its way: a write left waiting is called off in
  // the commit that brings the new page, or it would put the old days back over it.
  useLayoutEffect(() => {
    if (written.current === picked || isPagePending) return;
    const timer = setTimeout(() => {
      const url = new URL(window.location.href);
      if (url.pathname !== '/accounts') return;
      written.current = picked;
      for (const [name, value] of [
        ['date', dateValue],
        ['since', sinceValue],
      ] as const) {
        if (value) url.searchParams.set(name, value);
        else url.searchParams.delete(name);
      }
      if (url.href !== window.location.href) window.history.replaceState(null, '', url);
    }, URL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [picked, dateValue, sinceValue, isPagePending]);

  return { to, from, setTo, setFrom };
}

/** Plays the playhead from the compared date to today, a date at a time. */
function useReplay(from: number, end: number, onIndex: (index: number) => void) {
  const [isPlaying, setIsPlaying] = useState(false);
  const playing = useRef<{ stop: () => void } | null>(null);
  useEffect(() => () => playing.current?.stop(), []);
  const stop = () => {
    playing.current?.stop();
    setIsPlaying(false);
  };
  const toggle = () => {
    if (isPlaying) return stop();
    setIsPlaying(true);
    playing.current = animate(from, end, {
      duration: (end - from) * REPLAY_SECONDS_PER_DATE,
      ease: 'linear',
      onUpdate: (value) => onIndex(Math.round(value)),
      onComplete: () => setIsPlaying(false),
    });
  };
  return { isPlaying, stop, toggle };
}

const TOTAL_LABEL_ID = 'accounts-total-label';

interface TotalProps {
  label: string;
  lines: readonly TimelineLine[];
  dates: readonly string[];
  from: number;
  to: number;
  note: string | null;
}

/**
 * The page's figure, drawn as Analytics' Key figures are: its name and when it stands, the CHF
 * total on the playhead's date, and its change since the compared one. A balance is stated, not
 * judged, so the figure stays `ink` below zero too. The Accounts left out for want of an FX rate
 * are named. With nothing to sum it shows a dash and says why, never CHF 0.00.
 */
function Total({ label, lines, dates, from, to, note }: TotalProps) {
  const fmt = useFormatter();
  const now = totalOn(lines, to);
  const then = totalOn(lines, from);
  const leftOut = lines.filter((line) => isLeftOut(line, to));
  const isToday = to === dates.length - 1;
  return (
    <div role="group" aria-labelledby={TOTAL_LABEL_ID} className="flex flex-col gap-0.5">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span id={TOTAL_LABEL_ID} className="text-ink-soft">
          {label}
        </span>
        <span className="text-muted">{isToday ? 'Today' : `On ${fmt.date(dates[to]!)}`}</span>
      </p>
      {now.counted > 0 ? (
        <p className={KEY_FIGURE_AMOUNT_CLASS}>
          <RollingAmount text={fmt.amount(now.amountMinor, { currency: BASE_CURRENCY })} />
          {now.isPartial && <span className="text-base text-muted"> (partial)</span>}
        </p>
      ) : (
        <p className={`${KEY_FIGURE_AMOUNT_CLASS} text-muted`}>
          <span aria-hidden="true">—</span>
          <span className="sr-only">No total</span>
        </p>
      )}
      {now.counted > 0 && then.counted > 0 && (
        <p className="text-sm tabular-nums">
          <SignedChange
            minor={now.amountMinor - then.amountMinor}
            currency={BASE_CURRENCY}
            fmt={fmt}
          />{' '}
          <span className="text-muted">
            since {fmt.date(dates[from]!)}
            {(now.isPartial || then.isPartial) && ' (partial)'}
          </span>
        </p>
      )}
      {note && now.counted > 0 && <p className="text-xs text-muted">{note}</p>}
      {leftOut.length > 0 && (
        <p className="text-sm text-warning">
          Left out, no FX rate:{' '}
          {leftOut.map((line, index) => (
            <span key={line.id}>
              {index > 0 && ', '}
              <Link href={line.href} className="underline">
                {line.name}
              </Link>
            </span>
          ))}
        </p>
      )}
      {leftOut.length === 0 && now.counted === 0 && (
        <p className="text-sm text-muted">No Account was open yet</p>
      )}
    </div>
  );
}
