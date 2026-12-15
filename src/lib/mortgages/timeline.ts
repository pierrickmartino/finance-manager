/**
 * The Mortgage page's timeline of Tranches (GLOSSARY: Mortgage page): one time axis shared by
 * every Tranche, each drawn as a bar from its start date to its Maturity date, filled up to
 * today. Pure geometry, in percentages of the axis, so the page only lays it out.
 */

const DAY_MS = 86_400_000;
/**
 * How far past today, or past its start when that is later, the axis runs for a Tranche with no
 * Maturity date (SARON).
 */
const OPEN_END_DAYS = 365 * 2;
/** The least the axis shows after today, so today's mark never sits on its edge. */
const MIN_FUTURE_DAYS = 180;
/** The axis's length with no Tranche at all: a year from today. */
const EMPTY_DAYS = 365;
/** Each side's margin, as a share of the span, so a bar's ends never touch the axis's. */
const PAD_SHARE = 0.02;
/** The most year marks the axis carries; longer spans mark every 2, 5 or 10 years. */
const MAX_TICKS = 8;
const TICK_STEPS = [1, 2, 5, 10] as const;
const LARGEST_TICK_STEP = 20;

/** A Tranche's dates, as the timeline needs them. */
export interface TimelineTerms {
  startDate: string;
  maturityDate: string | null;
}

/** The axis, in days since the epoch. */
export interface TimelineAxis {
  startDay: number;
  endDay: number;
}

/** A Tranche's bar, in percentages of the axis; `elapsedPercent` is of the bar itself. */
export interface TrancheSpan {
  leftPercent: number;
  widthPercent: number;
  elapsedPercent: number;
  /** No Maturity date: the bar runs to the axis's end. */
  isOpenEnded: boolean;
}

const dayOf = (isoDate: string): number => Date.parse(`${isoDate}T00:00:00Z`) / DAY_MS;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** The axis that holds every Tranche and today, with a margin on both sides. */
export function timelineAxis(tranches: readonly TimelineTerms[], today: string): TimelineAxis {
  const todayDay = dayOf(today);
  if (tranches.length === 0) return { startDay: todayDay, endDay: todayDay + EMPTY_DAYS };
  const starts = tranches.map((tranche) => dayOf(tranche.startDate));
  const ends = tranches.map((tranche) =>
    tranche.maturityDate === null
      ? Math.max(todayDay, dayOf(tranche.startDate)) + OPEN_END_DAYS
      : dayOf(tranche.maturityDate),
  );
  const start = Math.min(todayDay, ...starts);
  const end = Math.max(todayDay + MIN_FUTURE_DAYS, ...ends);
  const pad = (end - start) * PAD_SHARE;
  return { startDay: start - pad, endDay: end + pad };
}

/** Where `isoDate` falls on the axis, 0 to 100, clamped to its ends. */
export function axisPercent(axis: TimelineAxis, isoDate: string): number {
  return percentOfDay(axis, dayOf(isoDate));
}

function percentOfDay(axis: TimelineAxis, day: number): number {
  const share = (day - axis.startDay) / (axis.endDay - axis.startDay);
  return clamp(share * 100, 0, 100);
}

/** The years whose 1 January falls on the axis, thinned to at most `MAX_TICKS` round years. */
export function yearTicks(axis: TimelineAxis): number[] {
  const yearOf = (day: number) => new Date(day * DAY_MS).getUTCFullYear();
  const firstDay = Math.ceil(axis.startDay);
  const first = yearOf(firstDay) + (dayOf(`${yearOf(firstDay)}-01-01`) < axis.startDay ? 1 : 0);
  const last = yearOf(Math.floor(axis.endDay));
  const years = Array.from({ length: Math.max(last - first + 1, 0) }, (_, i) => first + i);
  const step =
    TICK_STEPS.find((candidate) => years.filter((y) => y % candidate === 0).length <= MAX_TICKS) ??
    LARGEST_TICK_STEP;
  return years.filter((year) => year % step === 0);
}

/** A Tranche's bar on the axis, filled from its start up to today. */
export function trancheSpan(
  axis: TimelineAxis,
  tranche: TimelineTerms,
  today: string,
): TrancheSpan {
  const start = dayOf(tranche.startDate);
  const isOpenEnded = tranche.maturityDate === null;
  const end = tranche.maturityDate === null ? axis.endDay : dayOf(tranche.maturityDate);
  const leftPercent = percentOfDay(axis, start);
  const widthPercent = percentOfDay(axis, end) - leftPercent;
  const elapsed = end > start ? (dayOf(today) - start) / (end - start) : 1;
  return { leftPercent, widthPercent, elapsedPercent: clamp(elapsed * 100, 0, 100), isOpenEnded };
}

/** Past this share of the axis, a bar's label fits before its end; short of it, after. */
const LABEL_FLIP_PERCENT = 50;

/**
 * Which side of a bar's end its label sits on, so the label stays on the axis: before the end
 * (right-aligned to it) when the bar ends past the middle, after it otherwise.
 */
export function maturityLabelSide(
  span: Pick<TrancheSpan, 'leftPercent' | 'widthPercent'>,
): 'before' | 'after' {
  return span.leftPercent + span.widthPercent > LABEL_FLIP_PERCENT ? 'before' : 'after';
}

/** The open Tranche maturing soonest after today, or null when none has a Maturity date ahead. */
export function nextMaturity<T extends TimelineTerms & { isClosed: boolean }>(
  tranches: readonly T[],
  today: string,
): T | null {
  const ahead = tranches.filter(
    (tranche) => !tranche.isClosed && tranche.maturityDate !== null && tranche.maturityDate > today,
  );
  return ahead.reduce<T | null>(
    (soonest, tranche) =>
      soonest === null || (tranche.maturityDate ?? '') < (soonest.maturityDate ?? '')
        ? tranche
        : soonest,
    null,
  );
}
