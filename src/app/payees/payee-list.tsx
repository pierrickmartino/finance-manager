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
import { payeesHref, type PayeeSort } from './sort';
import { PayeeSortControl } from './sort-control';
import { payeeHref, payeesByInitial, payeeTotalText, type InitialSection } from './view';

interface PayeeListProps {
  /** The Payees the filter shows, in the list's order. */
  payees: Payee[];
  /** Every Payee's total (GLOSSARY: Payee total), by Payee id. */
  totals: ReadonlyMap<string, PayeeTotal>;
  selectedId: string | undefined;
  query: string;
  sort: PayeeSort;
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
 * The master list: a filter, the order, the Payees with their Payee totals, and adding one.
 * Every link keeps the selected Payee, the filter and the order that it doesn't change.
 */
export function PayeeList({ payees, totals, selectedId, query, sort, fmt }: PayeeListProps) {
  return (
    // The glass card's backdrop-filter makes it a stacking context, which traps the "New
    // Payee" menu's z-index inside it: lift the whole card while that menu is open, so the
    // menu draws over the detail card that follows it.
    <nav
      aria-label="Payees"
      className={`${CARD_CLASS} relative flex flex-col gap-3 p-3 has-[details[open]]:z-20`}
    >
      {/* A GET form: the filter lives in the URL (?q=), like the selected Payee (?payee=). */}
      <form role="search" action="/payees" className="flex items-center gap-1">
        {selectedId && <input type="hidden" name="payee" value={selectedId} />}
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
          <Link href={payeesHref({ payeeId: selectedId, sort })} className={GHOST_BUTTON_CLASS}>
            Clear
          </Link>
        )}
      </form>

      <PayeeSortControl sort={sort} selectedId={selectedId} query={query} />

      <div className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto">
        {sectionsOf(payees, sort).map(({ initial, payees: ofInitial }) => (
          <div key={initial ?? sort} className="flex flex-col gap-0.5">
            {initial && (
              <h2 className="px-2 text-xs font-semibold tracking-wide text-faint">{initial}</h2>
            )}
            <ul className="flex flex-col gap-0.5">
              {ofInitial.map((payee) => (
                <li key={payee.id}>
                  <PayeeLink
                    payee={payee}
                    totalText={payeeTotalText(totals.get(payee.id)?.totalMinor ?? null, fmt)}
                    total={totals.get(payee.id)}
                    fmt={fmt}
                    isActive={payee.id === selectedId}
                    query={query}
                    sort={sort}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
        {payees.length === 0 && (
          <p className="px-2 text-sm text-faint">
            {query ? `No Payee matches "${query}".` : 'No Payees yet.'}
          </p>
        )}
      </div>

      <div className="border-t border-rule pt-3">
        <Menu trigger="+ New Payee" triggerClassName={`${GHOST_BUTTON_CLASS} inline-block`}>
          <ActionForm action={createPayeeAction} label="New Payee" className="flex flex-col gap-2">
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
    </nav>
  );
}

interface PayeeLinkProps {
  payee: Payee;
  /** Its Payee total in CHF, or a dash with no activity in the last 12 months. */
  totalText: string;
  /** Its months, drawn as a sparkline when it had activity in the window. */
  total: PayeeTotal | undefined;
  fmt: Formatter;
  isActive: boolean;
  query: string;
  sort: PayeeSort;
}

function PayeeLink({ payee, totalText, total, fmt, isActive, query, sort }: PayeeLinkProps) {
  // An inactive Payee (no total) has no sparkline, and nothing to describe.
  const months = total?.totalMinor == null ? null : total.months;
  const monthsId = `payee-months-${payee.id}`;
  return (
    <>
      <Link
        href={payeeHref(payee.id, query, sort)}
        scroll={false}
        aria-current={isActive ? 'page' : undefined}
        aria-describedby={months ? monthsId : undefined}
        className={`group flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm ${
          isActive ? 'bg-ink text-on-ink' : 'hover:bg-sunken'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Logo name={payee.name} logoUrl={logoUrl(payee.website)} size="sm" />
          <span className="truncate">{payee.name}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {months && <PayeeSparklineMark months={months} isActive={isActive} />}
          <span className={`text-xs tabular-nums ${isActive ? 'opacity-70' : 'text-muted'}`}>
            {totalText}
          </span>
        </span>
      </Link>
      {/* Hidden, yet read as the row's description: the sparkline's months as text. */}
      {months && (
        <span id={monthsId} hidden>
          {payeeSparklineText(months, fmt)}
        </span>
      )}
    </>
  );
}
