'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  createContext,
  useContext,
  useState,
  useTransition,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { FieldError, INPUT_CLASS } from '@/components/form';
import { LINK_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from '@/components/surface';
import {
  ACCOUNT_KIND_LABELS,
  ACCOUNT_KINDS,
  type AccountKind,
} from '@/server/services/accounts/input';
import { accountsHref, filtersHref, rowClass } from './view';

/** What the Accounts page is waiting for: another Account, or other filters. */
type Target = { type: 'account'; id: string } | { type: 'filters' };

interface AccountsPending {
  /** What was asked for, while its page is on its way; null once it has arrived. */
  target: Target | null;
  /** Opens `href` in a transition: the old page stays up, shown as pending, until it arrives. */
  go: (href: string, target: Target) => void;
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
  const go = (href: string, next: Target) => {
    setTarget(next);
    startTransition(() => router.push(href, { scroll: false }));
  };
  return (
    <AccountsPendingContext value={{ target: isPending ? target : null, go }}>
      {children}
    </AccountsPendingContext>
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
      aria-current={isShownSelected ? 'true' : undefined}
      className={`${className} ${rowClass(isShownSelected, isArchived)}`}
    >
      {children}
    </Link>
  );
}

// The shared input and secondary button, which share a height; on a touch screen they grow to
// 44px tall (ADR-0034).
const CONTROL = `${INPUT_CLASS} pointer-coarse:min-h-11`;
const SHOW_BUTTON = `${SECONDARY_BUTTON_CLASS} pointer-coarse:min-h-11`;

interface BalanceFiltersProps {
  shownDate: string;
  requestedDate: string;
  /** The selected Account's id, or `new` for the New Account form: kept by the filters. */
  selected: string | undefined;
  kind: AccountKind | null;
  /** Today in Switzerland: the latest date balances can be asked for, and left out of the URL. */
  today: string;
  error: string | null;
}

/**
 * The `?date=` picker and the `?kind=` filter. The kind applies as soon as it is picked; the date,
 * which a picker changes a part at a time, applies on Show. Both keep the selected Account (or the
 * New Account form) and leave today out of the URL. Without script it is a plain GET form.
 */
export function BalanceFilters({
  shownDate,
  requestedDate,
  selected,
  kind,
  today,
  error,
}: BalanceFiltersProps) {
  const pending = usePending();

  const apply = (form: HTMLFormElement) => {
    const data = new FormData(form);
    const href = filtersHref(
      {
        account: selected,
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
  const todayHref = accountsHref({ account: selected, kind: kind ?? undefined });
  const onToday = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!pending || !isPlainClick(event)) return;
    event.preventDefault();
    pending.go(todayHref, { type: 'filters' });
  };

  return (
    <form
      aria-label="Balance date"
      onSubmit={onSubmit}
      className="flex flex-wrap items-center gap-2 text-sm"
    >
      {selected && <input type="hidden" name="account" value={selected} />}
      <label className="flex items-center gap-2">
        <span className="text-muted">Balances on</span>
        <input type="date" name="date" defaultValue={shownDate} max={today} className={CONTROL} />
      </label>
      <label className="flex items-center gap-2">
        <span className="text-muted">Kind</span>
        <select
          name="kind"
          defaultValue={kind ?? ''}
          onChange={(event) => event.currentTarget.form && apply(event.currentTarget.form)}
          className={CONTROL}
        >
          <option value="">All kinds</option>
          {ACCOUNT_KINDS.map((option) => (
            <option key={option} value={option}>
              {ACCOUNT_KIND_LABELS[option]}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className={SHOW_BUTTON}>
        Show
      </button>
      {requestedDate && (
        <Link href={todayHref} onClick={onToday} className={`touch-target ${LINK_BUTTON_CLASS}`}>
          Today
        </Link>
      )}
      {error && <FieldError message={error} />}
    </form>
  );
}
