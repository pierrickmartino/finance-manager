import { moneyOutScale } from '@/lib/reporting/interval-scale';
import type { Tag, TagTotal } from '@/server/services/tags';

/**
 * The Tags page's timeline, as numbers: every Tag a lane on one axis of months, from the first
 * month any Tag has something counted in to the last. The axis is every Tag's, whatever the filter
 * shows, so filtering moves nothing along it.
 */

export type TimelineMonth = TagTotal['intervals'][number];

/** A lane's net in one month. */
export interface LaneBar {
  /** The month's key: `2025-03`. */
  key: string;
  /** Its place on the axis. */
  column: number;
  valueMinor: number;
  /** In % of the lane, from its zero line: up for money out, down for a positive net. */
  height: number;
}

export interface Lane {
  id: string;
  name: string;
  /** Null when nothing is counted in the Period. */
  totalMinor: number | null;
  /** The Transactions its total counts. */
  transactionCount: number;
  /** Its booked months, one that nets to zero included, oldest first, on the lane's own scale. */
  bars: LaneBar[];
  /** Where its zero line stands, in % from its top. */
  zero: number;
}

/** A place the axis names. */
export interface AxisTick {
  column: number;
  /** What it names, as a reporting period key: `2025` or `2025-03`. */
  periodKey: string;
}

export interface Timeline {
  months: TimelineMonth[];
  /** How many months wide the axis is drawn: at least `MIN_COLUMNS`. */
  columns: number;
  ticks: AxisTick[];
  lanes: Lane[];
}

/** A year's months, so a short Period's bars are no wider than Last 12 months' are. */
export const MIN_COLUMNS = 12;
/** The longest stretch named by month; a longer one is named by year. */
const MAX_MONTH_NAMED = 13;
const MONTHS_PER_NAME = 3;
const MAX_YEARS_NAMED = 8;

type Totals = ReadonlyMap<string, TagTotal>;

/** `tags` as lanes, in their order, on the axis every Tag of `totals` shares. */
export function layoutTimeline(tags: readonly Tag[], totals: Totals): Timeline {
  const all = [...totals.values()];
  const every = all[0]?.intervals ?? [];
  const booked = new Set(all.flatMap(({ bookedKeys }) => bookedKeys));
  const isCounted = every.map(({ key }) => booked.has(key));
  const first = isCounted.indexOf(true);
  const months = first < 0 ? [] : every.slice(first, isCounted.lastIndexOf(true) + 1);
  return {
    months,
    columns: Math.max(MIN_COLUMNS, months.length),
    ticks: ticksOf(months),
    lanes: tags.map((tag) => laneOf(tag, totals.get(tag.id), first)),
  };
}

function laneOf({ id, name }: Tag, total: TagTotal | undefined, first: number): Lane {
  const intervals = total?.intervals ?? [];
  const booked = new Set(total?.bookedKeys);
  const { out, span } = moneyOutScale(intervals.map(({ valueMinor }) => valueMinor));
  const percent = (minor: number) => (span === 0 ? 0 : (Math.abs(minor) / span) * 100);
  return {
    id,
    name,
    totalMinor: total?.totalMinor ?? null,
    transactionCount: total?.transactionCount ?? 0,
    bars: intervals.flatMap(({ key, valueMinor }, i) =>
      booked.has(key) ? [{ key, column: i - first, valueMinor, height: percent(valueMinor) }] : [],
    ),
    zero: span === 0 ? 100 : percent(out),
  };
}

function ticksOf(months: readonly TimelineMonth[]): AxisTick[] {
  const named = months.map(({ key }, column) => ({ column, periodKey: key }));
  if (months.length <= MAX_MONTH_NAMED) {
    return named.filter(({ column }) => column % MONTHS_PER_NAME === 0);
  }
  const years = named
    .filter(({ periodKey }) => periodKey.endsWith('-01'))
    .map(({ column, periodKey }) => ({ column, periodKey: periodKey.slice(0, 4) }));
  const step = Math.ceil(years.length / MAX_YEARS_NAMED);
  return years.filter((_, i) => i % step === 0);
}

/**
 * The Tags by the last month they are booked in, the latest first; the ones with none last. Tags
 * alike keep their order.
 */
export function orderByLatest(tags: readonly Tag[], totals: Totals): Tag[] {
  // Months' keys sort as text; nothing sorts before them.
  const latest = (tag: Tag) => totals.get(tag.id)?.bookedKeys.toSorted().at(-1) ?? '';
  return [...tags].sort((a, b) => latest(b).localeCompare(latest(a)));
}

/** The month at `share` (0 to 1) of an axis `columns` months wide; undefined past either end. */
export function monthAt<Month>(
  months: readonly Month[],
  columns: number,
  share: number,
): Month | undefined {
  return months[Math.floor(share * columns)];
}
