import Link from 'next/link';
import { ActionForm } from '@/components/action-form';
import { Logo } from '@/components/logo';
import { Menu } from '@/components/menu';
import { INPUT_CLASS } from '@/components/named-list';
import {
  BADGE_CLASS,
  CARD_CLASS,
  DANGER_BUTTON_CLASS,
  GHOST_BUTTON_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { logoUrl } from '@/lib/website';
import { transactionCountLabel } from '@/lib/text';
import type { Payee, PayeeTotal } from '@/server/services/payees';
import type { TransactionListItem } from '@/server/services/transactions';
import { categoryText } from '@/app/transactions/transaction-display';
import {
  deletePayeeAction,
  mergePayeeAction,
  renamePayeeAction,
  updatePayeeWebsiteAction,
} from './actions';
import { LocationFields } from './form-location';
import { payeeTransactionsHref } from './month-bars';
import { PayeeMonthChart } from './payee-month-chart';
import type { PayeeListLocation } from './payee-list';
import { payeeTotalText } from './view';

interface PayeeDetailProps {
  payee: Payee;
  /** Its Payee total: its net and Transactions over the last 12 months to today, by month. */
  payeeTotal: PayeeTotal | undefined;
  /** Every Payee, to merge into. */
  payees: Payee[];
  /** Its latest Transactions, newest first. */
  recent: TransactionListItem[];
  /** The list's filter and order, which a merge keeps as it opens the Payee merged into. */
  location: PayeeListLocation;
  fmt: Formatter;
}

/**
 * The detail pane: one Payee's header and edits, its Payee total and Transactions in the last 12
 * months, a bar per month of them, its latest Transactions, and a link to all of them (of all
 * time, not only the window's).
 */
export function PayeeDetail({
  payee,
  payeeTotal,
  payees,
  recent,
  location,
  fmt,
}: PayeeDetailProps) {
  const { id, name, website, transactionCount } = payee;
  return (
    <section aria-label={`Payee ${name}`} className={`${CARD_CLASS} flex min-w-0 flex-col`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule p-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Logo name={name} logoUrl={logoUrl(website)} />
          <h2 className="truncate font-display text-lg tracking-tight">{name}</h2>
          {transactionCount === 0 && <span className={BADGE_CLASS.warning}>Unused</span>}
        </div>
        <PayeeMenu payee={payee} payees={payees} location={location} />
      </div>

      <TotalLine payeeId={id} payeeTotal={payeeTotal} fmt={fmt} />
      {payeeTotal && payeeTotal.totalMinor !== null && (
        <div data-pane-part="chart">
          <PayeeMonthChart payeeId={id} payeeName={name} months={payeeTotal.months} />
        </div>
      )}

      <h3
        data-pane-part="recent"
        className="px-4 pt-3 text-xs font-semibold tracking-wide text-faint uppercase"
      >
        Recent Transactions
      </h3>
      {recent.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-faint">
          No Transactions. An unused Payee can be deleted from Edit Payee.
        </p>
      ) : (
        <ul aria-label={`Recent Transactions of ${name}`} className="divide-y divide-rule">
          {recent.map((transaction) => (
            <RecentRow key={transaction.id} transaction={transaction} fmt={fmt} />
          ))}
        </ul>
      )}
      {transactionCount > 0 && (
        <Link
          href={payeeTransactionsHref(id)}
          className="border-t border-rule px-4 py-3 text-sm font-medium text-ink-soft hover:bg-paper"
        >
          All {transactionCountLabel(transactionCount)} →
        </Link>
      )}
    </section>
  );
}

interface TotalLineProps {
  payeeId: string;
  payeeTotal: PayeeTotal | undefined;
  fmt: Formatter;
}

/** "CHF -34.98 · 3 Transactions in 12 months", the count opening them on the Transactions list. */
function TotalLine({ payeeId, payeeTotal, fmt }: TotalLineProps) {
  const months = payeeTotal?.months ?? [];
  const first = months[0];
  const last = months.at(-1);
  const href = payeeTransactionsHref(
    payeeId,
    first && last ? { from: first.from, to: last.to } : undefined,
  );
  return (
    <p data-pane-part="total" className="px-4 pt-3 text-sm text-muted">
      <span className="font-medium text-ink tabular-nums">
        {payeeTotalText(payeeTotal?.totalMinor ?? null, fmt)}
      </span>
      {' · '}
      <Link href={href} className="hover:underline">
        {transactionCountLabel(payeeTotal?.transactionCount ?? 0)} in 12 months
      </Link>
    </p>
  );
}

function RecentRow({ transaction, fmt }: { transaction: TransactionListItem; fmt: Formatter }) {
  const classification = categoryText(transaction);
  return (
    <li className="flex items-center gap-4 px-4 py-2.5 text-sm">
      <span className="w-24 shrink-0 text-muted tabular-nums">
        {fmt.date(transaction.bookingDate)}
      </span>
      <Link
        href={`/transactions/${transaction.id}`}
        className="min-w-0 flex-1 truncate hover:underline"
      >
        {transaction.rawDescription || '(no description)'}
        <span className="block truncate text-xs text-faint">
          {transaction.accountName} · {classification}
        </span>
      </Link>
      <span
        className={`shrink-0 tabular-nums ${transaction.amountMinor > 0 ? 'text-positive' : ''}`}
      >
        {fmt.amount(transaction.amountMinor, { currency: transaction.currency })}
      </span>
    </li>
  );
}

interface PayeeMenuProps {
  payee: Payee;
  payees: Payee[];
  location: PayeeListLocation;
}

/** Rename, website, merge and delete, behind one menu. */
function PayeeMenu({ payee, payees, location }: PayeeMenuProps) {
  const { id, name, website, transactionCount } = payee;
  const others = payees.filter((other) => other.id !== id);
  return (
    <Menu trigger="Edit Payee" triggerClassName={GHOST_BUTTON_CLASS}>
      <ActionForm action={renamePayeeAction.bind(null, id)} label={`Rename ${name}`}>
        <input
          name="name"
          aria-label={`Name of ${name}`}
          defaultValue={name}
          required
          maxLength={100}
          className={`${INPUT_CLASS} min-w-0 flex-1`}
        />
        <button type="submit" className={GHOST_BUTTON_CLASS}>
          Rename
        </button>
      </ActionForm>
      <ActionForm
        // Remounted on save, so the field shows the website as kept (`https://www.x.com` → `x.com`).
        key={website ?? ''}
        action={updatePayeeWebsiteAction.bind(null, id)}
        label={`Change website of ${name}`}
        className="flex flex-col gap-1"
      >
        <div className="flex items-end gap-2">
          <input
            name="website"
            aria-label={`Website of ${name}`}
            defaultValue={website ?? ''}
            inputMode="url"
            placeholder="netflix.com"
            maxLength={2048}
            className={`${INPUT_CLASS} min-w-0 flex-1`}
          />
          <button type="submit" className={GHOST_BUTTON_CLASS}>
            Save website
          </button>
        </div>
        <p className="text-xs text-muted">
          Its logo is the site&apos;s icon, loaded from Google&apos;s favicon service, which then
          learns this Payee&apos;s website. Leave blank to show its initials.
        </p>
      </ActionForm>
      {others.length > 0 && (
        <ActionForm
          action={mergePayeeAction.bind(null, id)}
          label={`Merge ${name}`}
          confirmMessage={`Move every Transaction of "${name}" to the chosen Payee and delete "${name}"?`}
        >
          <LocationFields query={location.query} sort={location.sort} />
          <select
            name="targetId"
            aria-label={`Merge ${name} into`}
            required
            className={`${INPUT_CLASS} min-w-0 flex-1`}
          >
            <option value="">Merge into…</option>
            {others.map((other) => (
              <option key={other.id} value={other.id}>
                {other.name}
              </option>
            ))}
          </select>
          <button type="submit" className={GHOST_BUTTON_CLASS}>
            Merge
          </button>
        </ActionForm>
      )}
      <div className="border-t border-rule pt-3">
        {transactionCount === 0 ? (
          <ActionForm
            action={deletePayeeAction.bind(null, id)}
            label={`Delete ${name}`}
            confirmMessage={`Delete "${name}"?`}
          >
            <button type="submit" className={DANGER_BUTTON_CLASS}>
              Delete Payee
            </button>
          </ActionForm>
        ) : (
          <p className="text-xs text-muted">
            A Payee with Transactions can&apos;t be deleted; merge it into another instead.
          </p>
        )}
      </div>
    </Menu>
  );
}
