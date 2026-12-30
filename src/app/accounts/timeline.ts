/** Pure helpers for the Accounts page's timeline: its dates, its lines and what they sum to. */

import { ACCOUNT_KIND_LABELS } from '@/lib/accounts/kinds';
import { accountHref } from '@/lib/accounts/links';
import { lifePolicyPath } from '@/lib/pension/links';
import { realEstateHref } from '@/lib/real-estate/links';
import { logoUrl } from '@/lib/website';
import type { AccountLine, NetWorthLines } from '@/server/services/reporting/net-worth-lines';

/** How far back the timeline reaches: three years, and always a year before the date shown. */
const MONTHS_SHOWN = 36;
const MONTHS_COMPARED = 12;
/** A date typed from long ago stands on its own, with no month ends all the way back to it. */
const MAX_MONTHS = 180;

/** What a line was worth on one date. */
export interface LinePoint {
  /** Minor units of its own Currency. */
  minor: number;
  /** In CHF; null with no FX rate on the date. */
  chfMinor: number | null;
  /** The rate `chfMinor` is at, for a line in another Currency. */
  rate?: { rateToChf: string; rateDate: string };
}

/** One line of the page: an Account, a Real Estate or a Life policy, over the timeline's dates. */
export interface TimelineLine {
  id: string;
  type: 'account' | 'realEstate' | 'lifePolicy';
  name: string;
  /** The Bank it is listed under, or what stands beside the Accounts. */
  group: string;
  logoUrl: string | null;
  /** An Account's kind, in words; null for what is no Account. */
  kind: string | null;
  currency: string;
  /** Its own page. */
  href: string;
  /** Where a file is imported into it; null for one that imports none. */
  importHref: string | null;
  isArchived: boolean;
  /** Dormant (GLOSSARY) and not archived since. */
  isDormant: boolean;
  hasMismatch: boolean;
  /** One per date; null while it was not open, or before its first value. */
  points: (LinePoint | null)[];
}

export interface Timeline {
  /** Oldest first, today last. */
  dates: string[];
  lines: TimelineLine[];
}

export const REAL_ESTATE_GROUP = 'Real Estate';
export const LIFE_POLICY_GROUP = 'Life policies';

const parts = (date: string) => date.split('-').map(Number) as [number, number, number];

/** The last day of the month `back` months before the date's own. */
function monthEnd(date: string, back: number): string {
  const [year, month] = parts(date);
  const end = new Date(0);
  end.setUTCFullYear(year, month - back, 0);
  return end.toISOString().slice(0, 10);
}

const monthsBetween = (from: string, to: string): number => {
  const [fromYear, fromMonth] = parts(from);
  const [toYear, toMonth] = parts(to);
  return (toYear - fromYear) * 12 + toMonth - fromMonth;
};

/** The day a date is compared with unless another is picked: the month end a year before it. */
export const yearBefore = (date: string): string => monthEnd(date, MONTHS_COMPARED);

/**
 * The timeline's dates, oldest first: each month end from three years back (or a year before the
 * date shown, when that is earlier) to today, and the picked dates themselves, whatever their day.
 */
export function timelineDates(today: string, date: string, since: string | null): string[] {
  const earliest = [yearBefore(date), ...(since ? [since] : [])].sort()[0]!;
  const months = Math.min(MAX_MONTHS, Math.max(MONTHS_SHOWN, monthsBetween(earliest, today)));
  const ends = Array.from({ length: months }, (_, index) => monthEnd(today, index + 1));
  const picked = [yearBefore(date), date, ...(since ? [since] : []), today];
  return [...new Set([...ends, ...picked])].sort();
}

/** Where a date stands among the timeline's: itself, else the latest before it, else the first. */
export function indexOfDate(dates: readonly string[], date: string): number {
  return Math.max(
    0,
    dates.findLastIndex((other) => other <= date),
  );
}

/** Each date's place on the time axis, from 0 (the first) to 1 (the last). */
export function datePositions(dates: readonly string[]): number[] {
  const times = dates.map((date) => Date.parse(`${date}T00:00:00Z`));
  const first = times[0]!;
  const span = times.at(-1)! - first || 1;
  return times.map((time) => (time - first) / span);
}

/** The index of the position nearest to `at`. */
export function nearestIndex(positions: readonly number[], at: number): number {
  return positions.reduce(
    (best, position, index) =>
      Math.abs(position - at) < Math.abs(positions[best]! - at) ? index : best,
    0,
  );
}

function accountLine(
  { account, balances }: AccountLine,
  mismatched: ReadonlySet<string>,
  websites: ReadonlyMap<string, string | null>,
): TimelineLine {
  const canImport = account.importFormat !== null && account.archivedAt === null;
  return {
    id: account.id,
    type: 'account',
    name: account.name,
    group: account.bankName,
    logoUrl: logoUrl(websites.get(account.bankId) ?? null),
    kind: ACCOUNT_KIND_LABELS[account.kind],
    currency: account.currency,
    href: accountHref(account.id),
    importHref: canImport ? `${accountHref(account.id, { tab: 'manage' })}#import-file` : null,
    isArchived: account.archivedAt !== null,
    isDormant: account.isDormant && account.archivedAt === null,
    hasMismatch: mismatched.has(account.id),
    points: balances.map((balance) => {
      if (!balance) return null;
      const { balanceMinor: minor, chf } = balance;
      // A zero balance needs no FX rate.
      if (minor === 0 || !chf) return { minor, chfMinor: minor === 0 ? 0 : null };
      if (account.currency === 'CHF') return { minor, chfMinor: chf.amountMinor };
      const { rateToChf, rateDate } = chf.rate;
      return { minor, chfMinor: chf.amountMinor, rate: { rateToChf, rateDate } };
    }),
  };
}

function valuedLine(
  item: NetWorthLines['realEstate'][number],
  rest: Pick<TimelineLine, 'type' | 'group' | 'href'>,
): TimelineLine {
  return {
    ...rest,
    id: item.id,
    name: item.name,
    logoUrl: null,
    kind: null,
    currency: 'CHF',
    importHref: null,
    isArchived: false,
    isDormant: false,
    hasMismatch: false,
    points: item.values.map((minor) => (minor === null ? null : { minor, chfMinor: minor })),
  };
}

/** The page's lines: the Accounts, then each Real Estate, then each Life policy. */
export function timelineLines(
  { accounts, realEstate, lifePolicies }: NetWorthLines,
  mismatched: ReadonlySet<string>,
  websites: ReadonlyMap<string, string | null>,
): TimelineLine[] {
  return [
    ...accounts.map((line) => accountLine(line, mismatched, websites)),
    ...realEstate.map((item) =>
      valuedLine(item, {
        type: 'realEstate',
        group: REAL_ESTATE_GROUP,
        href: realEstateHref(item.id),
      }),
    ),
    ...lifePolicies.map((item) =>
      valuedLine(item, {
        type: 'lifePolicy',
        group: LIFE_POLICY_GROUP,
        href: lifePolicyPath(item.id),
      }),
    ),
  ];
}

/**
 * The timeline without the dates before anything was held, so a new user's chart is not years of
 * nothing. The picked dates stay, and always two dates, or there is no stretch to draw.
 */
export function withoutEmptyStart(timeline: Timeline, picked: readonly string[]): Timeline {
  const { dates, lines } = timeline;
  const isHeld = (index: number) => lines.some((line) => (line.points[index]?.minor ?? 0) !== 0);
  const firstHeld = dates.findIndex((_, index) => isHeld(index));
  const start = Math.max(
    0,
    Math.min(
      firstHeld === -1 ? dates.length : firstHeld - 1,
      dates.length - 2,
      ...picked.map((date) => indexOfDate(dates, date)),
    ),
  );
  return {
    dates: dates.slice(start),
    lines: lines.map((line) => ({ ...line, points: line.points.slice(start) })),
  };
}

/** Whether the list folds the line away under "Archived" on a date: archived, and holding nothing. */
export function isFolded(line: TimelineLine, index: number): boolean {
  return line.isArchived && (line.points[index]?.minor ?? 0) === 0;
}

/** Whether a line holds money its total leaves out, for want of an FX rate on the date. */
export function isLeftOut(line: TimelineLine, index: number): boolean {
  const point = line.points[index];
  return point != null && point.chfMinor === null;
}

/**
 * What lines sum to in CHF on a date, as Net worth sums them (GLOSSARY). Those with no FX rate are
 * left out, and those not open count for nothing: with none `counted` there is no total to show,
 * never a CHF 0.00 that means nothing.
 */
export function totalOn(
  lines: readonly TimelineLine[],
  index: number,
): { amountMinor: number; counted: number; isPartial: boolean } {
  const summed = lines.flatMap((line) => {
    const chfMinor = line.points[index]?.chfMinor;
    return chfMinor == null || isFolded(line, index) ? [] : [chfMinor];
  });
  return {
    amountMinor: summed.reduce((sum, value) => sum + value, 0),
    counted: summed.length,
    isPartial: lines.some((line) => isLeftOut(line, index)),
  };
}

export interface LineGroup {
  name: string;
  lines: TimelineLine[];
}

/** The lines under their Bank (or beside the Accounts), in the order they are listed. */
export function groupLines(lines: readonly TimelineLine[]): LineGroup[] {
  const names = [...new Set(lines.map((line) => line.group))];
  return names.map((name) => ({ name, lines: lines.filter((line) => line.group === name) }));
}

/** One group's part of the stack on one side of zero, as its two edges on each date. */
export interface Band {
  group: string;
  side: 'owned' | 'owed';
  inner: number[];
  outer: number[];
}

export interface Stack {
  bands: Band[];
  /** What the bands come to on each date: the line drawn over them. */
  net: number[];
  high: number;
  low: number;
}

/**
 * The chart's stack over `count` dates: what each group owns piled up from zero, what it owes
 * piled down from it. A group in `hidden` keeps its bands at no height, so they can fold away.
 */
export function stackOf(
  groups: readonly LineGroup[],
  count: number,
  isHidden: (group: LineGroup) => boolean = () => false,
): Stack {
  const zeros = Array<number>(count).fill(0);
  const sides = { owned: zeros, owed: zeros };
  const bands: Band[] = [];
  for (const group of groups) {
    const lines = isHidden(group) ? [] : group.lines;
    for (const side of ['owned', 'owed'] as const) {
      const inner = sides[side];
      const outer = inner.map((edge, index) => {
        const amounts = lines.map((line) => line.points[index]?.chfMinor ?? 0);
        const onSide = amounts.filter((minor) => (side === 'owned' ? minor > 0 : minor < 0));
        return onSide.reduce((sum, minor) => sum + minor, edge);
      });
      sides[side] = outer;
      bands.push({ group: group.name, side, inner, outer });
    }
  }
  return {
    bands,
    net: sides.owned.map((owned, index) => owned + sides.owed[index]!),
    high: Math.max(...sides.owned),
    low: Math.min(...sides.owed),
  };
}
