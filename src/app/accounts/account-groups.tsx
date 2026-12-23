'use client';

import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { NAV_FORWARD } from '@/components/nav-transition';
import { RollingAmount } from '@/components/rolling-amount';
import { SignedChange } from '@/components/signed-change';
import { BADGE_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { wholeChf } from '@/lib/real-estate/format';
import { realEstateHref } from '@/lib/real-estate/links';
import type { GroupColor } from './accounts-timeline';
import { AccountListNav } from './accounts-pending';
import {
  isFolded,
  isLeftOut,
  REAL_ESTATE_GROUP,
  totalOn,
  type LineGroup,
  type TimelineLine,
} from './timeline';
import { accountRowId } from './view';

interface AccountGroupsProps {
  groups: readonly LineGroup[];
  colorOf: GroupColor;
  /** The group drawn alone on the chart. */
  solo: string | null;
  onSolo: (name: string) => void;
  dates: readonly string[];
  from: number;
  to: number;
  /** The Account just created. */
  markedAccount: string | undefined;
  /** Whether a handle is about to move, or has: the amounts are then ready to roll. */
  isLive: boolean;
}

const MAX_ROLLING_LINES = 60;

/** An amount as plain text, its digits rolling once the page is live. */
function Amount({ text, isLive }: { text: string; isLive: boolean }) {
  return isLive ? <RollingAmount text={text} /> : text;
}

/** What every row reads. */
type RowContext = Pick<AccountGroupsProps, 'dates' | 'from' | 'to' | 'markedAccount' | 'isLive'>;

/**
 * Every line on the playhead's date under its Bank, each opening its own page: its balance in its
 * own Currency and its change since the compared date. An archived Account that holds nothing on
 * the date is folded away under "Archived", and comes back while the playhead stands where it did.
 */
export function AccountGroups(props: AccountGroupsProps) {
  const { groups, colorOf, solo, onSolo, dates, from, to, markedAccount } = props;
  // A rolling digit is a column of ten: past this many lines they would weigh the page down.
  const isLive = props.isLive && groups.flatMap((group) => group.lines).length <= MAX_ROLLING_LINES;
  const row = { dates, from, to, markedAccount, isLive };
  const folded = groups.flatMap((group) => group.lines.filter((line) => isFolded(line, to)));
  return (
    <AccountListNav className="gap-x-10 md:columns-2 xl:columns-3">
      {groups.map((group) => (
        <Group
          key={group.name}
          group={{ ...group, lines: group.lines.filter((line) => !isFolded(line, to)) }}
          color={colorOf(group)}
          isQuiet={solo !== null && solo !== group.name}
          isSolo={solo === group.name}
          onSolo={() => onSolo(group.name)}
          row={row}
        />
      ))}
      {folded.length > 0 && (
        <details className="break-inside-avoid pb-6">
          <summary className="cursor-pointer border-b border-rule py-2 text-sm text-muted pointer-coarse:py-3">
            Archived ({folded.length})
          </summary>
          <ul>
            {folded.map((line) => (
              <Row key={line.id} line={line} {...row} />
            ))}
          </ul>
        </details>
      )}
    </AccountListNav>
  );
}

interface GroupProps {
  group: LineGroup;
  color: string;
  isQuiet: boolean;
  isSolo: boolean;
  onSolo: () => void;
  row: RowContext;
}

/** A Bank with its CHF total; its name draws it alone on the chart, and all of them again. */
function Group({ group, color, isQuiet, isSolo, onSolo, row }: GroupProps) {
  const fmt = useFormatter();
  const total = totalOn(group.lines, row.to);
  if (group.lines.length === 0) return null;
  const isRealEstate = group.name === REAL_ESTATE_GROUP;
  return (
    <section
      aria-label={group.name}
      className={`break-inside-avoid pb-6 ${isQuiet ? 'text-muted' : ''}`}
    >
      <div className="flex items-center gap-2 border-b border-rule py-2 text-sm">
        <span
          aria-hidden
          className={`h-6 w-1 shrink-0 rounded-full transition-opacity ${isQuiet ? 'opacity-30' : ''}`}
          style={{ background: color }}
        />
        <Logo name={group.name} logoUrl={group.lines[0]!.logoUrl} size="sm" />
        <h2 className="min-w-0 flex-1 truncate font-semibold">
          <button
            type="button"
            aria-pressed={isSolo}
            title={isSolo ? 'Show every Bank on the chart' : 'Show alone on the chart'}
            onClick={onSolo}
            className="touch-target max-w-full truncate rounded-md -outline-offset-2 hover:underline"
          >
            {group.name}
          </button>
        </h2>
        {total.counted > 0 ? (
          <span className="shrink-0 tabular-nums">
            <Amount
              isLive={row.isLive}
              text={
                isRealEstate
                  ? wholeChf(total.amountMinor, fmt)
                  : fmt.amount(total.amountMinor, { currency: BASE_CURRENCY })
              }
            />
            {total.isPartial && ' (partial)'}
          </span>
        ) : (
          <span className="shrink-0">
            <span aria-hidden="true">—</span>
            <span className="sr-only">No {BASE_CURRENCY} total</span>
          </span>
        )}
      </div>
      <ul>
        {group.lines.map((line) => (
          <Row key={line.id} line={line} {...row} />
        ))}
      </ul>
    </section>
  );
}

/** A Real Estate reads its page on the same day; the others open on today. */
function hrefOn(line: TimelineLine, dates: readonly string[], to: number): string {
  if (line.type !== 'realEstate' || to === dates.length - 1) return line.href;
  return realEstateHref(line.id, dates[to]);
}

/** What a line with nothing on the date says instead of an amount. */
const emptyText = (line: TimelineLine) =>
  line.type === 'account' ? 'Not open yet' : 'No value yet';

const amountOf = (line: TimelineLine, minor: number, fmt: Formatter) =>
  line.type === 'realEstate'
    ? wholeChf(minor, fmt)
    : fmt.amount(minor, { currency: line.currency });

/** A line's row: the link covers it whole, the import's own link above it. */
function Row({
  line,
  dates,
  from,
  to,
  markedAccount,
  isLive,
}: RowContext & { line: TimelineLine }) {
  const fmt = useFormatter();
  const point = line.points[to];
  const then = line.points[from];
  const isMarked = line.id === markedAccount;
  const isEnded = line.isArchived || (line.type !== 'account' && point?.minor === 0);
  return (
    <li
      className={`relative rounded-md text-sm hover:bg-sunken ${isMarked ? 'bg-accent-tint' : ''}`}
    >
      <Link
        id={accountRowId(line.id)}
        href={hrefOn(line, dates, to)}
        transitionTypes={NAV_FORWARD}
        data-account-row=""
        aria-current={isMarked ? 'true' : undefined}
        className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded-md px-2 py-1.5 -outline-offset-2 ${isEnded ? 'text-muted' : ''}`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate" title={line.name}>
            {line.name}
          </span>
          <Marks line={line} index={to} />
        </span>
        <span className="text-right tabular-nums">
          {point ? (
            <Amount text={amountOf(line, point.minor, fmt)} isLive={isLive} />
          ) : (
            <span className="text-muted">{emptyText(line)}</span>
          )}
        </span>
        <span className="text-xs text-muted tabular-nums">{line.kind}</span>
        <span className="text-right text-xs text-muted tabular-nums">
          {point && then ? (
            <SignedChange
              minor={point.minor - then.minor}
              currency={line.currency}
              fmt={fmt}
              isWhole={line.type === 'realEstate'}
            />
          ) : (
            '—'
          )}
        </span>
        {point?.rate && point.chfMinor !== null && (
          <span className="col-span-2 text-xs text-muted tabular-nums">
            {fmt.amount(point.chfMinor, { currency: BASE_CURRENCY })} at {point.rate.rateToChf} (
            {fmt.date(point.rate.rateDate)})
          </span>
        )}
      </Link>
      {line.importHref && (
        // Beside the kind, over the row's link: a link can't hold another. A desk job: on a touch
        // screen it would crowd the row's own target (ADR-0034).
        <span className="pointer-events-none absolute top-6.5 left-2 text-xs pointer-coarse:hidden">
          <span aria-hidden className="invisible">
            {line.kind}
          </span>
          <span aria-hidden className="px-1 text-muted">
            ·
          </span>
          <Link
            href={line.importHref}
            aria-label={`Import a file into ${line.name}`}
            className="pointer-events-auto text-muted underline decoration-rule-strong hover:text-ink"
          >
            Import a file
          </Link>
        </span>
      )}
    </li>
  );
}

function Marks({ line, index }: { line: TimelineLine; index: number }) {
  const point = line.points[index];
  const endedAs =
    line.type !== 'account' && point?.minor === 0
      ? { realEstate: 'Sold', lifePolicy: 'Closed' }[line.type]
      : null;
  return (
    <>
      {line.isArchived && <span className="text-xs">(archived)</span>}
      {endedAs && <span className={`shrink-0 ${BADGE_CLASS.neutral}`}>{endedAs}</span>}
      {line.hasMismatch && <span className={`shrink-0 ${BADGE_CLASS.warning}`}>Mismatch</span>}
      {isLeftOut(line, index) && (
        <span className={`shrink-0 ${BADGE_CLASS.warning}`}>No FX rate</span>
      )}
    </>
  );
}
