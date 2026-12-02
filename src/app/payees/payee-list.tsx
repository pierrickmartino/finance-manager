import Link from 'next/link';
import { ActionForm } from '@/components/action-form';
import { Logo } from '@/components/logo';
import { Menu } from '@/components/menu';
import { INPUT_CLASS } from '@/components/named-list';
import { CARD_CLASS, GHOST_BUTTON_CLASS, PRIMARY_BUTTON_CLASS } from '@/components/surface';
import { logoUrl } from '@/lib/website';
import type { Payee } from '@/server/services/payees';
import { createPayeeAction } from './actions';
import { payeeHref, payeesByInitial } from './view';

interface PayeeListProps {
  /** The Payees the filter shows. */
  payees: Payee[];
  selectedId: string | undefined;
  query: string;
}

/** The master list: a filter, the Payees A-Z with their Transaction counts, and adding one. */
export function PayeeList({ payees, selectedId, query }: PayeeListProps) {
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
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Filter Payees…"
          aria-label="Filter Payees"
          className={`${INPUT_CLASS} min-w-0 flex-1`}
        />
        {query && (
          <Link
            href={selectedId ? payeeHref(selectedId, '') : '/payees'}
            className={GHOST_BUTTON_CLASS}
          >
            Clear
          </Link>
        )}
      </form>

      <div className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto">
        {payeesByInitial(payees).map(({ initial, payees: ofInitial }) => (
          <div key={initial} className="flex flex-col gap-0.5">
            <h2 className="px-2 text-xs font-semibold tracking-wide text-faint">{initial}</h2>
            <ul className="flex flex-col gap-0.5">
              {ofInitial.map((payee) => (
                <li key={payee.id}>
                  <PayeeLink payee={payee} isActive={payee.id === selectedId} query={query} />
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

function PayeeLink({ payee, isActive, query }: { payee: Payee; isActive: boolean; query: string }) {
  return (
    <Link
      href={payeeHref(payee.id, query)}
      scroll={false}
      aria-current={isActive ? 'page' : undefined}
      className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm ${
        isActive ? 'bg-ink text-on-ink' : 'hover:bg-sunken'
      }`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <Logo name={payee.name} logoUrl={logoUrl(payee.website)} size="sm" />
        <span className="truncate">{payee.name}</span>
      </span>
      <span className={`text-xs tabular-nums ${isActive ? 'opacity-70' : 'text-faint'}`}>
        {payee.transactionCount}
      </span>
    </Link>
  );
}
