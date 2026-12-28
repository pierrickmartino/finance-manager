import { TEXT_LINK_CLASS, GO_LINK_CLASS } from '@/components/surface';
import { BackLink } from '@/components/links';
import { PageHeader } from '@/components/page-header';
import { MissingPrerequisite } from '@/components/missing-prerequisite';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { NavTransition } from '@/components/nav-transition';
import { ACCOUNT_KIND_LABELS, type AccountKind } from '@/lib/accounts/kinds';
import { addHref } from '@/lib/add-param';
import type { Formatter } from '@/lib/format';
import { backLink, originFromParams } from '@/lib/reporting/drill-origin';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { listSnapshotMismatches } from '@/server/services/balance-snapshots';
import { listBanks, type Bank } from '@/server/services/banks';
import { getRateStatus } from '@/server/services/fx';
import { swissToday } from '@/server/services/fx/dates';
import { listHolders, type Holder } from '@/server/services/pension';
import {
  getNetWorthIncludingPension,
  type NetWorthIncludingPension,
} from '@/server/services/reporting/net-worth-including-pension';
import { listNetWorthLines } from '@/server/services/reporting/net-worth-lines';
import { CreateAccountForm } from '../account-form';
import { AccountsPendingProvider, AccountsPendingRegion } from '../accounts-pending';
import { AccountsTimeline } from '../accounts-timeline';
import { PensionLine } from '../pension-line';
import { RateStatusLine, RateStatusNotice } from '../rate-status';
import { SnapshotMismatches } from '../snapshot-mismatches';
import {
  indexOfDate,
  timelineDates,
  timelineLines,
  withoutEmptyStart,
  yearBefore,
} from '../timeline';
import {
  accountKindOf,
  accountsHref,
  filterByKind,
  invalidDateMessage,
  isFutureDate,
  netWorthNote,
  pickedSince,
  shownDate,
  totalLabel,
} from '../view';

export const metadata: Metadata = { title: 'Accounts · Finance Manager' };

interface AccountsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const param = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : undefined;

/** The pages whose figures open the Accounts, as their links name them, that it leads back to. */
const OPENING_PAGES: readonly string[] = ['analytics', 'financialHealth'];

/** Why the date shown is not the requested one, when it isn't: it was read as today. */
function dateNotice(requested: string, date: string, today: string, fmt: Formatter): string | null {
  if (!requested || requested === date) return null;
  return isFutureDate(requested, today)
    ? `${fmt.date(requested)} is still to come, so these are today's balances.`
    : invalidDateMessage(requested);
}

/**
 * Accounts (story 95, spec 43) read by time (ADR-0053): the total and its history, with the date
 * shown (`?date=`, today by default) on a playhead beside the date it is compared with (`?since=`,
 * a year before by default), and under it every Account by Bank, then each Real Estate and Life
 * policy Net worth counts too (ADR-0045, ADR-0048). `?kind=` narrows it all to one account kind,
 * which leaves those two out. An Account is added from the Add button, in the Add drawer
 * (`?add=account`, ADR-0046), then marked in the list (`?account=`). With no Account yet the page
 * says so, beside the Real Estate and Life policies, or alone when there is none.
 */
export default async function AccountsPage({ searchParams }: AccountsPageProps) {
  const ctx = await getServiceContext();
  const params = await searchParams;
  const requestedDate = param(params.date) ?? '';
  const kind = accountKindOf(param(params.kind));
  const today = swissToday();
  // Nothing is booked after today yet: a future date would show today's balances under its name.
  const date = shownDate(requestedDate, today);
  const pickedDate = pickedSince(param(params.since), date);
  const dates = timelineDates(today, date, pickedDate);
  const [netWorth, rateStatus, banks, holders, mismatches, includingPension, fmt] =
    await Promise.all([
      listNetWorthLines(ctx, { dates }),
      getRateStatus(ctx),
      listBanks(ctx),
      listHolders(ctx),
      listSnapshotMismatches(ctx),
      kind ? null : getNetWorthIncludingPension(ctx, { date: today }),
      getFormatter(),
    ]);
  const hasAccounts = netWorth.accounts.length > 0;
  // Narrowed to a kind, the total is only that kind's: Real Estate and Life policies are left out.
  const shown = {
    accounts: filterByKind(netWorth.accounts, kind),
    realEstate: kind ? [] : netWorth.realEstate,
    lifePolicies: kind ? [] : netWorth.lifePolicies,
  };
  if (!hasAccounts && shown.realEstate.length + shown.lifePolicies.length === 0) {
    return (
      <FirstAccount
        banks={banks}
        holders={holders}
        kind={kind}
        includingPension={includingPension}
        fmt={fmt}
      />
    );
  }

  const timeline = withoutEmptyStart(
    {
      dates,
      lines: timelineLines(
        shown,
        new Set(mismatches.map((check) => check.accountId)),
        new Map(banks.map((bank) => [bank.id, bank.website])),
      ),
    },
    pickedDate ? [date, pickedDate] : [date],
  );
  const since = timeline.dates[indexOfDate(timeline.dates, pickedDate ?? yearBefore(date))]!;
  const notice = dateNotice(requestedDate, date, today, fmt);

  return (
    <NavTransition>
      <AccountsPendingProvider>
        <section className="flex flex-col gap-6">
          <PageHeader
            title="Accounts"
            // Opened from a figure of Analytics: the way back to it, as a Drill-down has.
            back={
              OPENING_PAGES.includes(param(params.origin) ?? '') && (
                <BackLink {...backLink(originFromParams(params))} />
              )
            }
            context={notice && <p role="status">{notice}</p>}
            primary={<AddAccountButton />}
          />

          {/* Real Estate and Life policies are in CHF: with no Account, no FX rate is needed. */}
          {hasAccounts && <RateStatusNotice status={rateStatus} fmt={fmt} />}

          <SnapshotMismatches
            mismatches={mismatches}
            accounts={netWorth.accounts.map(({ account }) => account)}
          />

          {timeline.lines.length > 0 ? (
            <AccountsPendingRegion>
              <AccountsTimeline
                timeline={timeline}
                date={date}
                since={since}
                requestedDate={requestedDate}
                kind={kind}
                label={totalLabel(kind)}
                note={kind ? null : netWorthNote(shown.realEstate, shown.lifePolicies)}
                markedAccount={param(params.account)}
                pensionLine={{
                  today: !kind && <PensionLine figure={includingPension} isToday fmt={fmt} />,
                  otherDate: !kind && (
                    <PensionLine figure={includingPension} isToday={false} fmt={fmt} />
                  ),
                }}
                rateStatus={hasAccounts && <RateStatusLine status={rateStatus} fmt={fmt} />}
              />
            </AccountsPendingRegion>
          ) : (
            <p className="text-sm text-muted">
              No {kind ? ACCOUNT_KIND_LABELS[kind] : ''} Accounts.{' '}
              <Link href={accountsHref({ date: requestedDate })} className={TEXT_LINK_CLASS}>
                Show every kind
              </Link>
            </p>
          )}
          {!hasAccounts && <NoAccountYet />}
          <AddAccountDrawer banks={banks} holders={holders} kind={kind} />
        </section>
      </AccountsPendingProvider>
    </NavTransition>
  );
}

function AddAccountButton() {
  return <AddButton choices={[{ kind: 'account', item: 'Account' }]} />;
}

interface AddAccountDrawerProps {
  banks: Bank[];
  /** Whom a 3a Account can belong to. */
  holders: Holder[];
  /** The kind the list is narrowed to: the new Account's kind to start with. */
  kind: AccountKind | null;
}

/**
 * The Add drawer creating an Account (`?add=account`): its form, or, with no Bank yet, what is
 * missing and the way to add it.
 */
function AddAccountDrawer({ banks, holders, kind }: AddAccountDrawerProps) {
  return (
    <AddDrawer
      kind="account"
      title="Add Account"
      description="Where money is held at a Bank, with the balance it starts from."
    >
      {banks.length > 0 ? (
        <CreateAccountForm banks={banks} holders={holders} defaultKind={kind ?? undefined} />
      ) : (
        <MissingPrerequisite
          href={addHref('/banks', '', 'bank')}
          action="Add a Bank"
          after="first, then add its Accounts here."
        >
          An Account is held at a Bank, and there is none yet.
        </MissingPrerequisite>
      )}
    </AddDrawer>
  );
}

interface FirstAccountProps extends AddAccountDrawerProps {
  includingPension: NetWorthIncludingPension | null;
  fmt: Formatter;
}

/** Said beside the Add button until the first Account is added. */
function NoAccountYet() {
  return (
    <p className="text-sm text-muted">
      No Accounts yet. An Account holds a balance at a Bank: add one to follow it here.
    </p>
  );
}

/**
 * The page with nothing Net worth counts: no filters, total or FX notices over nothing, only the
 * Add button and a line saying there is no Account yet.
 */
function FirstAccount({ banks, holders, kind, includingPension, fmt }: FirstAccountProps) {
  return (
    <AccountsPendingProvider>
      <section className="flex flex-col gap-6">
        <PageHeader title="Accounts" primary={<AddAccountButton />} />
        <NoAccountYet />
        {kind && (
          <Link href={accountsHref({})} className={`self-start ${GO_LINK_CLASS}`}>
            Show every kind
          </Link>
        )}
        {!kind && <PensionLine figure={includingPension} isToday fmt={fmt} />}
        <AddAccountDrawer banks={banks} holders={holders} kind={kind} />
      </section>
    </AccountsPendingProvider>
  );
}
