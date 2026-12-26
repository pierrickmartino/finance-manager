'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useTransition,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { ChoiceField } from '@/components/choice-field';
import { DateField } from '@/components/date-field';
import { LINK_BUTTON_CLASS } from '@/components/surface';
import { Button } from '@/components/ui/button';
import { ACCOUNT_KIND_LABELS, ACCOUNT_KINDS, type AccountKind } from '@/lib/accounts/kinds';
import { accountRowId, accountsHref, filtersHref } from './view';

/** What to say, and where focus goes, once the page asked for has arrived. */
interface Arrival {
  /** Announced in the page's status region (a created Account, say). */
  announce?: string;
  /** The Account whose row takes focus. */
  focusAccount?: string;
  /** Replaces the current history entry rather than adding one (closing the Add drawer). */
  replace?: boolean;
}

interface AccountsPending {
  /** Whether a page asked for is on its way. */
  isPending: boolean;
  /** Opens `href` in a transition: the old page stays up, shown as pending, until it arrives. */
  go: (href: string, arrival?: Arrival) => void;
}

const AccountsPendingContext = createContext<AccountsPending | null>(null);

/**
 * Holds the Accounts page while other filters are read, as ADR-0035 holds Analytics over a Period
 * change: the navigation runs in a transition, and what will change (`AccountsPendingRegion`) is
 * dimmed and `aria-busy`. Without script the filters are a plain form.
 */
export function AccountsPendingProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // Written to the DOM, not to state: what to do once the page arrives is no part of the render.
  const arrival = useRef<Arrival | null>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const go = (href: string, nextArrival?: Arrival) => {
    arrival.current = nextArrival ?? null;
    startTransition(() =>
      nextArrival?.replace
        ? router.replace(href, { scroll: false })
        : router.push(href, { scroll: false }),
    );
  };
  // Once the page asked for is up: say what happened, and take focus where it asked.
  useEffect(() => {
    const done = arrival.current;
    if (isPending || !done) return;
    if (done.announce && status.current) status.current.textContent = done.announce;
    if (done.focusAccount) document.getElementById(accountRowId(done.focusAccount))?.focus();
    arrival.current = null;
  }, [isPending]);
  return (
    <AccountsPendingContext value={{ isPending, go }}>
      {children}
      <p ref={status} role="status" className="sr-only" />
    </AccountsPendingContext>
  );
}

/** The `go` of the page's pending state, for a client part that navigates (the Add drawer's form). */
export function usePendingGo(): AccountsPending['go'] | null {
  return useContext(AccountsPendingContext)?.go ?? null;
}

/** Whether a page asked for is on its way. */
export function useIsPagePending(): boolean {
  return useContext(AccountsPendingContext)?.isPending ?? false;
}

const ROW_SELECTOR = 'a[data-account-row]';

/** The list's rows a key can move to: those laid out at this width (a folded Account's is not). */
function visibleRows(nav: HTMLElement): HTMLAnchorElement[] {
  return [...nav.querySelectorAll<HTMLAnchorElement>(ROW_SELECTOR)].filter(
    (row) => row.offsetParent !== null,
  );
}

const KEY_STEPS: Record<string, (index: number, count: number) => number> = {
  ArrowDown: (index, count) => Math.min(index + 1, count - 1),
  ArrowUp: (index) => Math.max(index - 1, 0),
  Home: () => 0,
  End: (_index, count) => count - 1,
};

/**
 * The Account list's frame: Arrow keys, Home and End move focus from row to row and Enter opens
 * the focused one. Tab still walks the rows.
 */
export function AccountListNav({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const step = KEY_STEPS[event.key];
    if (!step || !(event.target instanceof HTMLElement)) return;
    const rows = visibleRows(event.currentTarget);
    const index = rows.indexOf(event.target as HTMLAnchorElement);
    if (index === -1) return;
    event.preventDefault();
    rows[step(index, rows.length)]?.focus();
  };
  return (
    <nav aria-label="Account list" onKeyDown={onKeyDown} className={className}>
      {children}
    </nav>
  );
}

function usePending(): AccountsPending | null {
  return useContext(AccountsPendingContext);
}

/** The part of the page a pending navigation will change, dimmed and `aria-busy` meanwhile. */
export function AccountsPendingRegion({ children }: { children: ReactNode }) {
  const isPending = useIsPagePending();
  return (
    <div
      aria-busy={isPending || undefined}
      data-testid="accounts-pending"
      className={`transition-opacity duration-200 ease-out ${isPending ? 'opacity-50' : ''}`}
    >
      {children}
    </div>
  );
}

/** A plain left click, which the page may take over; any other opens the link as the browser would. */
function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

// The fields and the button share a height; on a touch screen they grow to 44px tall (ADR-0034).
const TOUCH_HEIGHT = 'pointer-coarse:min-h-11';
/** A filter's field beside its quiet label, on one line. */
const INLINE_FIELD = 'flex-row items-center gap-2';
const INLINE_LABEL = 'font-normal text-muted';

interface BalanceFiltersProps {
  /** The date on the playhead. */
  date: string;
  /** The compared date, when it is not the usual one: kept by the kind filter. */
  since: string;
  kind: AccountKind | null;
  /** Today in Switzerland: left out of the URL. */
  today: string;
  /** Moves the playhead to a date, asking the server for one the timeline does not hold. */
  onShowDate: (date: string) => void;
}

/**
 * The date on the playhead, to type a day exactly, and the `?kind=` filter. The kind applies as
 * soon as it is picked; the date, which a picker changes a part at a time, applies on Show
 * balances (or Enter). Without script it is a plain GET form.
 */
export function BalanceFilters({ date, since, kind, today, onShowDate }: BalanceFiltersProps) {
  const pending = usePending();
  const dateId = useId();

  const applyKind = (form: HTMLFormElement) => {
    // The date on the playhead, not one half typed.
    const picked = String(new FormData(form).get('kind') ?? '');
    pending?.go(filtersHref({ date, since, kind: picked }, today));
  };
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (!pending) return;
    event.preventDefault();
    onShowDate(String(new FormData(event.currentTarget).get('date') || today));
  };
  const onToday = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    onShowDate(today);
  };

  return (
    <form
      aria-label="Balance date"
      onSubmit={onSubmit}
      // The kind applies as soon as it is picked (its field reports the pick as a change).
      onChange={(event) => {
        const field = event.target;
        if (field instanceof HTMLSelectElement && field.name === 'kind')
          applyKind(event.currentTarget);
      }}
      className="flex flex-wrap items-center gap-2 text-sm"
    >
      <label htmlFor={dateId} className={INLINE_LABEL}>
        Balances on
      </label>
      <DateField
        // Remounted as the playhead moves, so it always reads its date.
        key={date}
        id={dateId}
        label="Balances date"
        name="date"
        value={date}
        className={TOUCH_HEIGHT}
      />
      <ChoiceField
        label="Kind"
        name="kind"
        defaultValue={kind ?? ''}
        className={INLINE_FIELD}
        labelClassName={INLINE_LABEL}
        triggerClassName={TOUCH_HEIGHT}
        options={[
          { value: '', label: 'All kinds' },
          ...ACCOUNT_KINDS.map((option) => ({ value: option, label: ACCOUNT_KIND_LABELS[option] })),
        ]}
      />
      <Button type="submit" variant="secondary" className={TOUCH_HEIGHT}>
        Show balances
      </Button>
      {date !== today && (
        <Link
          href={accountsHref({ kind: kind ?? undefined })}
          onClick={onToday}
          className={`touch-target ${LINK_BUTTON_CLASS}`}
        >
          Today
        </Link>
      )}
    </form>
  );
}
