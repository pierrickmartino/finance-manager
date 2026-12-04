import Link from 'next/link';
import { ActionForm } from '@/components/action-form';
import { Logo } from '@/components/logo';
import { Menu } from '@/components/menu';
import { INPUT_CLASS } from '@/components/named-list';
import { CARD_CLASS, GHOST_BUTTON_CLASS, PRIMARY_BUTTON_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { logoUrl } from '@/lib/website';
import type { Payee, PayeeTotal } from '@/server/services/payees';
import { createPayeeAction } from './actions';
import { payeeSparklineText } from './payee-sparkline';
import { PayeeSparklineMark } from './payee-sparkline-mark';
import { LocationFields } from './form-location';
import { payeesHref, type PayeeSort, type PayeesLocation } from './sort';
import { PayeeSortControl } from './sort-control';
import {
  payeeCountText,
  payeeHref,
  payeesByInitial,
  payeeTotalText,
  type InitialSection,
} from './view';

/** Where the list stands: the selected Payee, the filter and the order. */
export interface PayeeListLocation extends PayeesLocation {
  query: string;
  sort: PayeeSort;
}

interface PayeeListProps {
  /** The Payees the filter shows, in the list's order. */
  payees: Payee[];
  /** Every Payee's total (GLOSSARY: Payee total), by Payee id. */
  totals: ReadonlyMap<string, PayeeTotal>;
  location: PayeeListLocation;
  fmt: Formatter;
}

/**
 * The list's sections: A-Z under initial headings, or by spend as one section with no heading
 * (an initial would repeat out of order).
 */
function sectionsOf(
  payees: Payee[],
  sort: PayeeSort,
): Array<Partial<InitialSection> & { payees: Payee[] }> {
  return sort === 'spend' ? [{ payees }] : payeesByInitial(payees);
}

/**
 * The master list: a filter, the order, the Payees as tiles with their Payee totals, and adding one.
 * Every link keeps the selected Payee, the filter and the order that it doesn't change.
 */
export function PayeeList({ payees, totals, location, fmt }: PayeeListProps) {
  return (
    // The glass card's backdrop-filter makes it a stacking context, which traps the "New
    // Payee" menu's z-index inside it: lift the whole card while that menu is open, so the
    // menu draws over the detail card that follows it.
    <nav
      aria-label="Payees"
      className={`${CARD_CLASS} relative flex flex-col gap-3 p-3 has-[details[open]]:z-20`}
    >
      <PayeeFilter location={location} />
      <PayeeSortControl location={location} />
      <div className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto">
        {sectionsOf(payees, location.sort).map(({ initial, payees: ofInitial }) => (
          <div key={initial ?? location.sort} className="flex flex-col gap-0.5">
            {initial && (
              <h2 className="px-2 text-xs font-semibold tracking-wide text-faint">{initial}</h2>
            )}
            <ul className="flex flex-col gap-2">
              {ofInitial.map((payee) => (
                <li key={payee.id}>
                  <PayeeLink
                    payee={payee}
                    total={totals.get(payee.id)}
                    fmt={fmt}
                    location={location}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
        {payees.length === 0 && (
          <p className="px-2 text-sm text-faint">
            {location.query ? `No Payee matches "${location.query}".` : 'No Payees yet.'}
          </p>
        )}
      </div>
      <NewPayeeMenu location={location} />
    </nav>
  );
}

/** A GET form: the filter lives in the URL (?q=), like the selected Payee (?payee=). */
function PayeeFilter({ location }: { location: PayeeListLocation }) {
  const { payeeId, query, sort } = location;
  return (
    <form role="search" action="/payees" className="flex items-center gap-1">
      {payeeId && <input type="hidden" name="payee" value={payeeId} />}
      {sort === 'spend' && <input type="hidden" name="sort" value={sort} />}
      <input
        type="search"
        name="q"
        defaultValue={query}
        placeholder="Filter Payees…"
        aria-label="Filter Payees"
        className={`${INPUT_CLASS} min-w-0 flex-1`}
      />
      {query && (
        <Link href={payeesHref({ payeeId, sort })} className={GHOST_BUTTON_CLASS}>
          Clear
        </Link>
      )}
    </form>
  );
}

/** Adding a Payee, which then opens in the list as it stands. */
function NewPayeeMenu({ location }: { location: PayeeListLocation }) {
  return (
    <div className="border-t border-rule pt-3">
      <Menu trigger="+ New Payee" triggerClassName={`${GHOST_BUTTON_CLASS} inline-block`}>
        <ActionForm action={createPayeeAction} label="New Payee" className="flex flex-col gap-2">
          <LocationFields query={location.query} sort={location.sort} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            Payee name
            <input name="name" required maxLength={100} className={INPUT_CLASS} />
          </label>
          <button type="submit" className={PRIMARY_BUTTON_CLASS}>
            Add Payee
          </button>
        </ActionForm>
      </Menu>
    </div>
  );
}

interface PayeeLinkProps {
  payee: Payee;
  /**
   * Its Payee total: its net in CHF (a dash with no activity in the last 12 months), its months,
   * drawn as a sparkline, and its Transactions in the window, as a bare count.
   */
  total: PayeeTotal | undefined;
  fmt: Formatter;
  location: PayeeListLocation;
}

/**
 * A Payee as a small tile: its logo, name and count of Transactions in 12 months, its Payee
 * total as the tile's headline, and its sparkline across the foot. The bare count is said in
 * full in its tooltip and, with the months, in the tile's description.
 */
function PayeeLink({ payee, total, fmt, location }: PayeeLinkProps) {
  const isActive = payee.id === location.payeeId;
  // An inactive Payee (no total) has no count, no sparkline, and nothing to describe.
  const active = total?.totalMinor == null ? null : total;
  const descriptionId = `payee-months-${payee.id}`;
  const quiet = isActive ? 'opacity-70' : 'text-muted';
  return (
    <>
      <Link
        href={payeeHref(payee.id, location.query, location.sort)}
        scroll={false}
        aria-current={isActive ? 'page' : undefined}
        aria-describedby={active ? descriptionId : undefined}
        className={`group flex flex-col gap-1.5 rounded-lg border px-3 pt-2.5 pb-2 ${
          isActive ? 'border-ink bg-ink text-on-ink' : 'border-rule hover:bg-sunken'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Logo name={payee.name} logoUrl={logoUrl(payee.website)} size="sm" />
          <span className="truncate text-sm font-medium">{payee.name}</span>
          {active && (
            <span
              aria-hidden
              title={payeeCountText(active.transactionCount)}
              className={`ml-auto shrink-0 text-xs tabular-nums ${quiet}`}
            >
              {active.transactionCount}
            </span>
          )}
        </span>
        <span className="font-display text-lg leading-tight font-semibold tabular-nums">
          {payeeTotalText(active?.totalMinor ?? null, fmt)}
        </span>
        {active ? (
          <PayeeSparklineMark months={active.months} isActive={isActive} />
        ) : (
          <span className={`text-xs ${quiet}`}>No activity in 12 months</span>
        )}
      </Link>
      {/* Hidden, yet read as the tile's description: the count in full, the months as text. */}
      {active && (
        <span id={descriptionId} hidden>
          {`${payeeCountText(active.transactionCount)}. ${payeeSparklineText(active.months, fmt)}`}
        </span>
      )}
    </>
  );
}
