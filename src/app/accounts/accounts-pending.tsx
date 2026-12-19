'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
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
import {
  ACCOUNT_KIND_LABELS,
  ACCOUNT_KINDS,
  type AccountKind,
} from '@/server/services/accounts/input';
import { DETAIL_HEADING_ID } from './detail-heading';
import { accountsHref, filtersHref, rowClass, SELECTED_ACCOUNT_COOKIE } from './view';

/** What the Accounts page is waiting for: another Account, or other filters. */
type Target = { type: 'account'; id: string } | { type: 'filters' };

/** What to say, and where focus goes, once the page asked for has arrived. */
interface Arrival {
  /** Announced in the page's status region (a created Account, say). */
  announce?: string;
  /** Moves focus to the detail pane's heading. */
  focusDetail?: boolean;
  /** Replaces the current history entry rather than adding one (closing the Add drawer). */
  replace?: boolean;
}

interface AccountsPending {
  /** What was asked for, while its page is on its way; null once it has arrived. */
  target: Target | null;
  /** Opens `href` in a transition: the old page stays up, shown as pending, until it arrives. */
  go: (href: string, target: Target, arrival?: Arrival) => void;
}

const AccountsPendingContext = createContext<AccountsPending | null>(null);

/**
 * Holds the Accounts page while another Account or other filters are read, as ADR-0035 holds
 * Analytics over a Period change: the navigation runs in a transition, the picked row shows as
 * selected at once, and what will change (`AccountsPendingRegion`) is dimmed and `aria-busy`.
 * Without script the rows and the filters are plain links and a plain form.
 */
export function AccountsPendingProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [target, setTarget] = useState<Target | null>(null);
  // Written to the DOM, not to state: what to do once the page arrives is no part of the render.
  const arrival = useRef<Arrival | null>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const go = (href: string, next: Target, nextArrival?: Arrival) => {
    setTarget(next);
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
    if (done.focusDetail) document.getElementById(DETAIL_HEADING_ID)?.focus();
    arrival.current = null;
  }, [isPending]);
  return (
    <AccountsPendingContext value={{ target: isPending ? target : null, go }}>
      {children}
      <p ref={status} role="status" className="sr-only" />
    </AccountsPendingContext>
  );
}

/** The `go` of the page's pending state, for a client part that navigates (the Add drawer's form). */
export function usePendingGo(): AccountsPending['go'] | null {
  return useContext(AccountsPendingContext)?.go ?? null;
}

/**
 * Keeps the Account the page shows as the default selection of the next visit (`selectAccount`):
 * the page itself is a server render, so the browser writes the cookie.
 */
export function RememberSelection({ accountId }: { accountId: string }) {
  useEffect(() => {
    document.cookie = `${SELECTED_ACCOUNT_COOKIE}=${encodeURIComponent(accountId)}; path=/accounts; max-age=31536000; samesite=lax`;
  }, [accountId]);
  return null;
}

const ROW_SELECTOR = 'a[data-account-row]';

/** The list's rows a key can move to: those laid out at this width (one link per row is hidden). */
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
 * The Account list's frame: Arrow keys, Home and End move focus from row to row and Enter selects
 * the focused one; the detail pane's heading then opens it. Tab still walks the rows.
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

/**
 * A part of the page that a pending navigation will change, dimmed and `aria-busy` meanwhile: the
 * detail pane on any, the list and the total only when the filters change.
 */
export function AccountsPendingRegion({
  part,
  className = '',
  children,
}: {
  part: 'detail' | 'list';
  className?: string;
  children: ReactNode;
}) {
  const target = usePending()?.target;
  const isPending = target != null && (part === 'detail' || target.type === 'filters');
  return (
    <div
      aria-busy={isPending || undefined}
      data-testid={part === 'detail' ? 'accounts-pending' : undefined}
      className={`${className} transition-opacity duration-200 ease-out ${isPending ? 'opacity-50' : ''}`}
    >
      {children}
    </div>
  );
}

/** A plain left click, which the page may take over; any other opens the link as the browser would. */
function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/**
 * An Account row selecting the Account into the detail pane: while its pane is on the way it
 * already shows as selected (and the row selected before no longer does).
 */
export function AccountRowLink({
  href,
  accountId,
  isSelected,
  isArchived,
  className,
  children,
}: {
  href: string;
  accountId: string;
  isSelected: boolean;
  isArchived: boolean;
  className: string;
  children: ReactNode;
}) {
  const pending = usePending();
  const target = pending?.target;
  const isShownSelected = target?.type === 'account' ? target.id === accountId : isSelected;
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!pending || !isPlainClick(event)) return;
    event.preventDefault();
    pending.go(href, { type: 'account', id: accountId });
  };
  return (
    <Link
      href={href}
      scroll={false}
      onClick={onClick}
      data-account-row=""
      aria-current={isShownSelected ? 'true' : undefined}
      className={`${className} ${rowClass(isShownSelected, isArchived)}`}
    >
      {children}
    </Link>
  );
}

// The fields and the button share a height; on a touch screen they grow to 44px tall (ADR-0034).
const TOUCH_HEIGHT = 'pointer-coarse:min-h-11';
/** A filter's field beside its quiet label, on one line. */
const INLINE_FIELD = 'flex-row items-center gap-2';
const INLINE_LABEL = 'font-normal text-muted';

interface BalanceFiltersProps {
  shownDate: string;
  requestedDate: string;
  /** The selected Account's id: kept by the filters. */
  selected: string | undefined;
  kind: AccountKind | null;
  /** Today in Switzerland: the latest date balances can be asked for, and left out of the URL. */
  today: string;
}

/**
 * The `?date=` picker and the `?kind=` filter. The kind applies as soon as it is picked; the date,
 * which a picker changes a part at a time, applies on Show balances (or Enter). Both keep the selected Account and
 * leave today out of the URL. Without script it is a plain GET form.
 */
export function BalanceFilters({
  shownDate,
  requestedDate,
  selected,
  kind,
  today,
}: BalanceFiltersProps) {
  const pending = usePending();
  const dateId = useId();

  // A row picked a moment ago, its page still on the way, is the selection the filters keep.
  const target = pending?.target;
  const account = target?.type === 'account' ? target.id : selected;
  const apply = (form: HTMLFormElement) => {
    const data = new FormData(form);
    const href = filtersHref(
      {
        account,
        date: String(data.get('date') ?? ''),
        kind: String(data.get('kind') ?? ''),
      },
      today,
    );
    pending?.go(href, { type: 'filters' });
  };
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (!pending) return;
    event.preventDefault();
    apply(event.currentTarget);
  };
  const todayHref = accountsHref({ account, kind: kind ?? undefined });
  const onToday = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!pending || !isPlainClick(event)) return;
    event.preventDefault();
    pending.go(todayHref, { type: 'filters' });
  };

  return (
    <form
      aria-label="Balance date"
      onSubmit={onSubmit}
      // The kind applies as soon as it is picked (its field reports the pick as a change).
      onChange={(event) => {
        const field = event.target;
        if (field instanceof HTMLSelectElement && field.name === 'kind') apply(event.currentTarget);
      }}
      className="flex flex-wrap items-center gap-2 text-sm"
    >
      {selected && <input type="hidden" name="account" value={selected} />}
      <label htmlFor={dateId} className={INLINE_LABEL}>
        Balances on
      </label>
      <DateField
        id={dateId}
        label="Balances on"
        name="date"
        value={shownDate}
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
      {requestedDate && (
        <Link href={todayHref} onClick={onToday} className={`touch-target ${LINK_BUTTON_CLASS}`}>
          Today
        </Link>
      )}
    </form>
  );
}
