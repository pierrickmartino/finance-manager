import Link from 'next/link';
import { ActionForm } from '@/components/action-form';
import { Menu } from '@/components/menu';
import { INPUT_CLASS } from '@/components/named-list';
import {
  CARD_CLASS,
  GHOST_BUTTON_CLASS,
  GROUP_LABEL_CLASS,
  LIST_ITEM_CLASS,
  LIST_ITEM_QUIET_CLASS,
  PRIMARY_BUTTON_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
import type { Payee, PayeeTotal } from '@/server/services/payees';
import { createPayeeAction } from './actions';
import { payeeSparklineText } from './payee-sparkline';
import { PayeeSparklineMark } from './payee-sparkline-mark';
import { LocationFields } from './form-location';
import { payeesHref, type PayeesPageLocation } from './location';
import type { PayeeSort } from './sort';
import { PayeeSortControl } from './sort-control';
import {
  payeeCountText,
  payeeHref,
  payeesByInitial,
  payeeTotalText,
  type InitialSection,
} from './view';

interface PayeeListProps {
  /** The Payees the filter shows, in the list's order. */
  payees: Payee[];
  /** Every Payee's total (GLOSSARY: Payee total), by Payee id. */
  totals: ReadonlyMap<string, PayeeTotal>;
  location: PayeesPageLocation;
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
 * The master list: a filter, the order, the Payees as compact rows with their Payee totals over the
 * Period, and adding one. Every link keeps the selected Payee, the filter, the order and the
 * Period that it doesn't change.
 */
export function PayeeList({ payees, totals, location, fmt }: PayeeListProps) {
  return (
    // Lift the whole card while the "New Payee" menu is open, so the menu draws over the
    // detail card that follows it.
    <nav
      aria-label="Payees"
      className={`${CARD_CLASS} relative flex flex-col gap-3 p-3 has-[details[open]]:z-20`}
    >
      <PayeeFilter location={location} />
      <PayeeSortControl location={location} />
      <div className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto">
        {sectionsOf(payees, location.sort).map(({ initial, payees: ofInitial }) => (
          <div key={initial ?? location.sort} className="flex flex-col gap-1">
            {initial && <h2 className={`px-2 ${GROUP_LABEL_CLASS}`}>{initial}</h2>}
            <ul className="flex flex-col gap-0.5">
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
          <p className="px-2 text-sm text-muted">
            {location.query ? `No Payee matches "${location.query}".` : 'No Payees yet.'}
          </p>
        )}
      </div>
      <NewPayeeMenu location={location} />
    </nav>
  );
}

/** A GET form: the filter lives in the URL (?q=), like the selected Payee (?payee=). */
function PayeeFilter({ location }: { location: PayeesPageLocation }) {
  const { query } = location;
  return (
    <form role="search" action="/payees" className="flex items-center gap-1">
      <LocationFields location={location} omit={['q']} />
      <input
        type="search"
        name="q"
        defaultValue={query}
        placeholder="Filter Payees…"
        aria-label="Filter Payees"
        className={`${INPUT_CLASS} min-w-0 flex-1`}
      />
      {query && (
        <Link href={payeesHref({ ...location, query: '' })} className={GHOST_BUTTON_CLASS}>
          Clear
        </Link>
      )}
    </form>
  );
}

/** Adding a Payee, which then opens in the list as it stands. */
function NewPayeeMenu({ location }: { location: PayeesPageLocation }) {
  return (
    <div className="border-t border-rule pt-3">
      <Menu trigger="+ New Payee" triggerClassName={`${GHOST_BUTTON_CLASS} inline-block`}>
        <ActionForm action={createPayeeAction} label="New Payee" className="flex flex-col gap-2">
          <LocationFields location={location} omit={['payee']} />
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
   * Its Payee total: its net in CHF (a dash with no activity in the Period), its Intervals,
   * drawn as a sparkline, and its Transactions in the Period, said in its description.
   */
  total: PayeeTotal | undefined;
  fmt: Formatter;
  location: PayeesPageLocation;
}

/**
 * A Payee as a compact row, like a group in the Categories list: its name and Payee total on one
 * line, its sparkline across the foot. No logo, to keep the list dense; the count of Transactions
 * in the Period and the Intervals are said in the row's description.
 */
function PayeeLink({ payee, total, fmt, location }: PayeeLinkProps) {
  const isActive = payee.id === location.payeeId;
  // An inactive Payee (no total) has no sparkline and nothing to describe.
  const active = total?.totalMinor == null ? null : total;
  const descriptionId = `payee-intervals-${payee.id}`;
  return (
    <>
      <Link
        href={payeeHref(payee.id, location)}
        scroll={false}
        aria-current={isActive ? 'page' : undefined}
        aria-describedby={active ? descriptionId : undefined}
        className={`group flex flex-col gap-1 rounded-lg px-2 py-1.5 text-sm ${
          isActive ? LIST_ITEM_CLASS.selected : LIST_ITEM_CLASS.idle
        }`}
      >
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate">{payee.name}</span>
          <span
            className={`shrink-0 text-xs tabular-nums ${
              isActive ? LIST_ITEM_QUIET_CLASS.selected : LIST_ITEM_QUIET_CLASS.idle
            }`}
          >
            {payeeTotalText(active?.totalMinor ?? null, fmt)}
          </span>
        </span>
        {active && <PayeeSparklineMark intervals={active.intervals} isActive={isActive} />}
      </Link>
      {/* Hidden, yet read as the row's description: the count in full, the Intervals as text. */}
      {active && (
        <span id={descriptionId} hidden>
          {`${payeeCountText(active.transactionCount)}. ${payeeSparklineText(active.intervals, fmt)}`}
        </span>
      )}
    </>
  );
}
