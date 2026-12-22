import Link from 'next/link';
import type { ComponentProps } from 'react';
import { NAV_FORWARD } from '@/components/nav-transition';
import { BADGE_CLASS, GROUP_LABEL_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { lifePolicyPath } from '@/lib/pension/links';
import { wholeChf } from '@/lib/real-estate/format';
import { realEstateHref } from '@/lib/real-estate/links';
import type { ValuedLifePolicy } from '@/server/services/pension';
import type { RealEstateValue } from '@/server/services/real-estate';
import { ROW_QUIET_CLASS, rowClass, totalChfMinor } from './view';

interface RealEstateLinesProps {
  realEstate: readonly RealEstateValue[];
  /** The requested `?date=`, kept by each link so the Real Estate page reads the same day. */
  date: string;
  fmt: Formatter;
}

/**
 * Each Real Estate under the Accounts, as Net worth counts it (ADR-0045): its name, a sold one
 * marked and muted, and its value on the page's date in whole CHF, each linking to its Real
 * Estate page on that date.
 * The heading carries their CHF total, as a Bank's does. Nothing when there is none.
 */
export function RealEstateLines({ realEstate, date, fmt }: RealEstateLinesProps) {
  return (
    <ValuedLines
      title="Real Estate"
      headingId="accounts-real-estate"
      total={wholeChf(totalChfMinor([], realEstate).amountMinor, fmt)}
      lines={realEstate.map((item) => ({
        id: item.id,
        name: item.name,
        href: realEstateHref(item.id, date),
        endedAs: item.isSold ? 'Sold' : null,
        amount: wholeChf(item.valueMinor, fmt),
      }))}
    />
  );
}

interface LifePolicyLinesProps {
  lifePolicies: readonly ValuedLifePolicy[];
  fmt: Formatter;
}

/**
 * Each Life policy under the Accounts, as Net worth counts it (ADR-0047): its name, a closed one
 * marked and muted, and its surrender value on the page's date, saying so before its first, each
 * linking to its own page. The heading carries their CHF total. Nothing when there is none.
 */
export function LifePolicyLines({ lifePolicies, fmt }: LifePolicyLinesProps) {
  const chf = (minor: number) => fmt.amount(minor, { currency: BASE_CURRENCY });
  return (
    <ValuedLines
      title="Life policies"
      headingId="accounts-life-policies"
      total={chf(totalChfMinor([], lifePolicies).amountMinor)}
      transitionTypes={NAV_FORWARD}
      lines={lifePolicies.map((item) => ({
        id: item.id,
        name: item.name,
        href: lifePolicyPath(item.id),
        endedAs: item.isClosed ? 'Closed' : null,
        amount: item.valueDate === null ? null : chf(item.valueMinor),
      }))}
    />
  );
}

/** What is valued by hand and counted in Net worth, as a row of the list. */
interface ValuedLine {
  id: string;
  name: string;
  href: string;
  /** The badge of one that is no longer held: "Sold", "Closed". */
  endedAs: string | null;
  /** Its value on the page's date; null before its first. */
  amount: string | null;
}

interface ValuedLinesProps {
  title: string;
  headingId: string;
  total: string;
  lines: readonly ValuedLine[];
  transitionTypes?: ComponentProps<typeof Link>['transitionTypes'];
}

/** A group of them, headed as a Bank is; nothing when it holds none. */
function ValuedLines({ title, headingId, total, lines, transitionTypes }: ValuedLinesProps) {
  if (lines.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="flex flex-col">
      <div
        className={`flex items-center justify-between gap-3 px-2 pt-3 pb-1 ${GROUP_LABEL_CLASS}`}
      >
        <h2 id={headingId} className="truncate">
          {title}
        </h2>
        <span className="shrink-0 whitespace-nowrap tabular-nums">{total}</span>
      </div>
      <ul className="flex flex-col">
        {lines.map(({ id, name, href, endedAs, amount }) => (
          <li key={id}>
            <Link
              href={href}
              transitionTypes={transitionTypes}
              className={`flex ${rowClass(false, endedAs !== null)}`}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate" title={name}>
                  {name}
                </span>
                {endedAs && <span className={`shrink-0 ${BADGE_CLASS.neutral}`}>{endedAs}</span>}
              </span>
              {amount === null ? (
                <span className={`shrink-0 ${ROW_QUIET_CLASS}`}>No value yet</span>
              ) : (
                <span className="shrink-0 whitespace-nowrap tabular-nums">{amount}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
