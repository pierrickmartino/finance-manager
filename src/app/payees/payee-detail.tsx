import { TotalAmount } from '@/components/total-amount';
import { GoLink } from '@/components/links';
import Link from 'next/link';
import { ActionForm } from '@/components/action-form';
import { IntervalBarChart } from '@/components/interval-bar-chart';
import { Logo } from '@/components/logo';
import { Menu } from '@/components/menu';
import { ChoiceField } from '@/components/choice-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  BADGE_CLASS,
  DETAIL_GRID_CLASS,
  GHOST_BUTTON_CLASS,
  GROUP_LABEL_CLASS,
  SECTION_TITLE_CLASS,
  TEXT_LINK_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { logoUrl } from '@/lib/website';
import { transactionCountLabel } from '@/lib/text';
import type { Payee, PayeeTotal } from '@/server/services/payees';
import type { TransactionListItem } from '@/server/services/transactions';
import { RecentRow } from '@/app/transactions/recent-row';
import {
  deletePayeeAction,
  mergePayeeAction,
  renamePayeeAction,
  updatePayeeWebsiteAction,
} from './actions';
import { mergeConfirmations } from './edits';
import { LocationFields } from './form-location';
import { payeesHref, type PayeesPageLocation } from './location';
import { GrownBars } from './open-payee';
import { payeeTransactionsHref } from './payee-links';

interface PayeeDetailProps {
  payee: Payee;
  /** Its Payee total: its net and Transactions over the page's Period, by Interval. */
  payeeTotal: PayeeTotal | undefined;
  /** The Period's name, which the total line states: "Last 12 months", "Year to date". */
  periodLabel: string;
  /** Every Payee, to merge into. */
  payees: Payee[];
  /** Its latest Transactions, newest first. */
  recent: TransactionListItem[];
  /**
   * How many Transactions the Transactions list shows under it, of all time. Fewer than those
   * using it when a split Transaction's lines all name other Payees (ADR-0006).
   */
  listedCount: number;
  /** The map's filter and Period, which a merge keeps as it opens the Payee merged into. */
  location: PayeesPageLocation;
  fmt: Formatter;
}

/**
 * What a Payee's tile grows into: its name and edits, then side by side on a wide screen its Payee
 * total with a bar per Interval of the Period, and its latest Transactions with a link to all of
 * them (of all time, whatever the Period).
 */
export function PayeeDetail({
  payee,
  payeeTotal,
  periodLabel,
  payees,
  recent,
  listedCount,
  location,
  fmt,
}: PayeeDetailProps) {
  const { id, name, website, transactionCount } = payee;
  return (
    <section aria-label={`Payee ${name}`} className="@container min-w-0 scroll-mt-4">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-rule p-4">
        <Logo name={name} logoUrl={logoUrl(website)} />
        <h2 className={`${SECTION_TITLE_CLASS} min-w-0 truncate`}>{name}</h2>
        {transactionCount === 0 && <span className={BADGE_CLASS.warning}>Unused</span>}
        <div className="ml-auto flex items-center gap-1">
          <Link
            href={payeesHref({ ...location, payeeId: undefined })}
            scroll={false}
            data-back-to-map
            className={GHOST_BUTTON_CLASS}
          >
            Back to the map
          </Link>
          {/* Last, at the right edge: its panel hangs to the left, and would leave a phone's screen. */}
          <PayeeMenu payee={payee} payees={payees} location={location} />
        </div>
      </header>
      <div className={DETAIL_GRID_CLASS}>
        <div className="flex min-w-0 flex-col pb-4">
          <TotalLine payeeId={id} payeeTotal={payeeTotal} periodLabel={periodLabel} fmt={fmt} />
          {payeeTotal && payeeTotal.totalMinor !== null && (
            <GrownBars payeeId={id}>
              <IntervalBarChart
                name={name}
                intervals={payeeTotal.intervals.map((interval) => ({
                  ...interval,
                  href: payeeTransactionsHref(id, interval),
                }))}
              />
            </GrownBars>
          )}
        </div>

        <div className="flex min-w-0 flex-col">
          <h3 data-pane-part="recent" className={`px-4 pt-3 ${GROUP_LABEL_CLASS}`}>
            Recent Transactions
          </h3>
          {recent.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">
              {transactionCount === 0
                ? 'No Transactions. An unused Payee can be deleted from Edit Payee.'
                : 'No Transactions listed under it: the Split lines of those using it name other Payees or are Transfers.'}
            </p>
          ) : (
            <ul aria-label={`Recent Transactions of ${name}`} className="divide-y divide-rule">
              {recent.map((transaction) => (
                <RecentRow key={transaction.id} transaction={transaction} fmt={fmt} />
              ))}
            </ul>
          )}
          {listedCount > 0 && (
            <GoLink href={payeeTransactionsHref(id)} className="border-t border-rule px-4 py-3">
              All {transactionCountLabel(listedCount)}
            </GoLink>
          )}
        </div>
      </div>
    </section>
  );
}

interface TotalLineProps {
  payeeId: string;
  payeeTotal: PayeeTotal | undefined;
  periodLabel: string;
  fmt: Formatter;
}

/**
 * "CHF -34.98 · 3 Transactions · Last 12 months", the count opening them on the Transactions list
 * over the Period's dates.
 */
function TotalLine({ payeeId, payeeTotal, periodLabel, fmt }: TotalLineProps) {
  const intervals = payeeTotal?.intervals ?? [];
  const first = intervals[0];
  const last = intervals.at(-1);
  const href = payeeTransactionsHref(
    payeeId,
    first && last ? { from: first.from, to: last.to } : undefined,
  );
  return (
    <p data-pane-part="total" className="px-4 pt-3 text-sm text-muted">
      <span className="font-medium text-ink tabular-nums">
        <TotalAmount minor={payeeTotal?.totalMinor ?? null} fmt={fmt} />
      </span>
      {' · '}
      <Link href={href} className={TEXT_LINK_CLASS}>
        {transactionCountLabel(payeeTotal?.transactionCount ?? 0)}
      </Link>
      {` · ${periodLabel}`}
    </p>
  );
}

interface PayeeMenuProps {
  payee: Payee;
  payees: Payee[];
  location: PayeesPageLocation;
}

/** Rename, website, merge and delete, behind one menu. */
function PayeeMenu({ payee, payees, location }: PayeeMenuProps) {
  const { id, name, website, transactionCount } = payee;
  const others = payees.filter((other) => other.id !== id);
  return (
    <Menu trigger="Edit Payee" triggerClassName={GHOST_BUTTON_CLASS}>
      <ActionForm
        action={renamePayeeAction.bind(null, id)}
        label={`Rename ${name}`}
        isClosingMenuOnSuccess
        successMessage="Payee renamed."
      >
        <Input
          name="name"
          aria-label={`Name of ${name}`}
          defaultValue={name}
          required
          maxLength={100}
          className="min-w-0 flex-1"
        />
        <Button type="submit" variant="ghost">
          Rename
        </Button>
      </ActionForm>
      <ActionForm
        // Remounted on save, so the field shows the website as kept (`https://www.x.com` → `x.com`).
        key={website ?? ''}
        action={updatePayeeWebsiteAction.bind(null, id)}
        label={`Change website of ${name}`}
        className="flex flex-col gap-1"
      >
        <div className="flex items-end gap-2">
          <Input
            name="website"
            aria-label={`Website of ${name}`}
            defaultValue={website ?? ''}
            inputMode="url"
            placeholder="netflix.com"
            maxLength={2048}
            className="min-w-0 flex-1"
          />
          <Button type="submit" variant="ghost">
            Save website
          </Button>
        </div>
        <p className="text-xs text-muted">
          Its logo is the site&apos;s own icon, fetched from the site by this app. Leave blank to
          show its initials.
        </p>
      </ActionForm>
      {others.length > 0 && (
        <ActionForm
          action={mergePayeeAction.bind(null, id)}
          label={`Merge ${name}`}
          confirmMessage={`Move every Transaction of "${name}" to the chosen Payee and delete "${name}"?`}
          confirmByValue={{ field: 'targetId', messages: mergeConfirmations(payee, payees) }}
        >
          <LocationFields location={location} omit={['payee']} />
          <ChoiceField
            label={`Merge ${name} into`}
            isLabelHidden
            name="targetId"
            required
            placeholder="Merge into…"
            className="min-w-0 flex-1"
            options={others.map((other) => ({ value: other.id, label: other.name }))}
          />
          <Button type="submit" variant="ghost">
            Merge
          </Button>
        </ActionForm>
      )}
      <div className="border-t border-rule pt-3">
        {transactionCount === 0 ? (
          <ActionForm
            action={deletePayeeAction.bind(null, id)}
            label={`Delete ${name}`}
            confirmMessage={`Delete "${name}"?`}
          >
            <LocationFields location={location} omit={['payee']} />
            <Button type="submit" variant="destructive">
              Delete Payee
            </Button>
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
