import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PeriodPendingProvider, PeriodPendingRegion } from '@/app/analytics/period-pending';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { BADGE_CLASS, PAGE_TITLE_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { TitleRow } from '@/components/title-row';
import { accountHref } from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import { realEstatePath } from '@/lib/real-estate/links';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { NotFoundError } from '@/server/services/errors';
import { swissToday } from '@/server/services/fx/dates';
import {
  getMortgageSummary,
  listPledgeCandidates,
  listTrancheCandidates,
  readMortgageOverPeriod,
  type MortgageSummary,
  type PledgedSummary,
} from '@/server/services/mortgages';
import { listRealEstate } from '@/server/services/real-estate';
import { AddTrancheForm, UnpledgeButton } from '../mortgage-forms';
import { MORTGAGES_PATH, mortgagePeriodOf, type MortgageParams } from '../view';
import { KeyFigures } from './key-figures';
import { ManageMortgage } from './manage-mortgage';
import { MortgagePeriodControl } from './mortgage-period-control';
import { PeriodBreakdown, PeriodSection } from './period-section';
import { HEAD_CELL, NUMBER_CELL, NUMBER_HEAD_CELL } from '@/components/table-cells';
import { TrancheTimeline } from './tranche-timeline';
import { NAV_BACK, NavTransition } from '@/components/nav-transition';

export const metadata: Metadata = { title: 'Mortgage · Finance Manager' };

interface MortgagePageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<MortgageParams>;
}

/** What `read` returns, or the 404 page once the Mortgage is gone. */
async function orNotFound<T>(read: Promise<T>): Promise<T> {
  try {
    return await read;
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/**
 * The Mortgage page (GLOSSARY: Mortgage page), read by time, since its decisions are Maturity
 * dates: a ruled row of key figures (Outstanding balance, Net debt, the Effective rate over the
 * page's Period and the time left to the next Maturity date), then each Tranche as a bar from its
 * start to its Maturity date on one shared axis with today marked, then over the page's own
 * Period (`?period=`, Last 12 months when absent) its Mortgage interest and Debt reduction beside
 * the Pledged 3a Accounts, then each Tranche's and Pledged 3a's figures over the Period. Every
 * form to edit folds away at the foot; a Tranche is added from the Add button, in the Add drawer
 * (`?add=tranche`, ADR-0046), the Mortgage fixed.
 */
export default async function MortgagePage({ params, searchParams }: MortgagePageProps) {
  const { id } = await params;
  const preset = mortgagePeriodOf(await searchParams);
  const today = swissToday();
  const ctx = await getServiceContext();
  // All read at once, keyed by the id: a missing Mortgage turns into the 404 page.
  const [summary, period, trancheCandidates, pledgeCandidates, realEstate, fmt] = await orNotFound(
    Promise.all([
      getMortgageSummary(ctx, id, { date: today }),
      readMortgageOverPeriod(ctx, id, { preset, today }),
      listTrancheCandidates(ctx, id),
      listPledgeCandidates(ctx),
      listRealEstate(ctx, { date: today }),
      getFormatter(),
    ]),
  );

  return (
    <NavTransition>
      <PeriodPendingProvider>
        <section className="flex flex-col gap-8">
          <header className="flex flex-col gap-1">
            <Link
              transitionTypes={NAV_BACK}
              href={MORTGAGES_PATH}
              className="self-start text-sm text-muted hover:underline"
            >
              ← Mortgages
            </Link>
            <TitleRow aside={<AddButton choices={[{ kind: 'tranche', item: 'Tranche' }]} />}>
              <h1 className={PAGE_TITLE_CLASS}>{summary.name}</h1>
            </TitleRow>
            <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
              <SecuredOn realEstate={summary.realEstate} />
              {/* Keyed by Period, so More shows the Period read once a pick arrives. */}
              <MortgagePeriodControl
                key={preset}
                mortgageId={summary.id}
                period={preset}
                today={today}
              />
            </div>
          </header>
          <PeriodPendingRegion>
            <div className="flex flex-col gap-8">
              <KeyFigures summary={summary} period={period} fmt={fmt} />
              <TrancheTimeline summary={summary} fmt={fmt} />
              <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-2">
                <PeriodSection period={period} fmt={fmt} />
                <PledgedSection summary={summary} fmt={fmt} />
              </div>
              <PeriodBreakdown period={period} fmt={fmt} />
            </div>
          </PeriodPendingRegion>
          <ManageMortgage
            summary={summary}
            pledgeCandidates={pledgeCandidates}
            realEstate={realEstate}
          />
          <AddDrawer
            kind="tranche"
            title="Add Tranche"
            description={`A part of ${summary.name}, held in a loan Account, with its own terms.`}
          >
            <AddTrancheForm
              mortgage={{ id: summary.id, name: summary.name }}
              candidates={trancheCandidates}
              tranches={summary.tranches}
            />
          </AddDrawer>
        </section>
      </PeriodPendingProvider>
    </NavTransition>
  );
}

/** The Real Estate the Mortgage is secured on, linked; or a prompt to choose one. */
function SecuredOn({ realEstate }: { realEstate: MortgageSummary['realEstate'] }) {
  if (realEstate === null) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <span className={BADGE_CLASS.warning}>No Real Estate</span>
        <a href="#real-estate-of-mortgage" className="text-ink-soft hover:underline">
          Choose the Real Estate it is secured on
        </a>
      </p>
    );
  }
  return (
    <p className="text-sm text-muted">
      Secured on{' '}
      <Link href={realEstatePath(realEstate.id)} className="font-medium text-ink hover:underline">
        {realEstate.name}
      </Link>
    </p>
  );
}

interface SummaryProps {
  summary: MortgageSummary;
  fmt: Formatter;
}

/** The 3a Accounts pledged to the Mortgage today; pledging another is under Manage. */
function PledgedSection({ summary, fmt }: SummaryProps) {
  return (
    <section aria-labelledby="pledged" className="flex flex-col">
      <h2 id="pledged" className={`${SECTION_TITLE_CLASS} pb-2`}>
        Pledged 3a
      </h2>
      {summary.pledged.length === 0 ? (
        <p className="border-t border-rule py-2 text-sm text-muted">
          No 3a pledged to this Mortgage.
        </p>
      ) : (
        <PledgedTable mortgageId={summary.id} pledged={summary.pledged} fmt={fmt} />
      )}
    </section>
  );
}

interface PledgedTableProps {
  mortgageId: string;
  pledged: readonly PledgedSummary[];
  fmt: Formatter;
}

function PledgedTable({ mortgageId, pledged, fmt }: PledgedTableProps) {
  return (
    <table aria-label="Pledged 3a" className="w-full text-sm">
      <thead className="sr-only">
        <tr>
          <th className={HEAD_CELL}>3a Account</th>
          <th className={NUMBER_HEAD_CELL}>Balance</th>
          <th className={HEAD_CELL}>Actions</th>
        </tr>
      </thead>
      <tbody className="border-t border-rule [&>tr]:border-b [&>tr]:border-rule">
        {pledged.map((account) => (
          <tr key={account.accountId}>
            <td className="py-2">
              <Link
                href={accountHref(account.accountId)}
                className="font-medium underline hover:no-underline"
              >
                {account.accountName}
              </Link>
              <span className="block text-xs text-muted">{account.bankName}</span>
            </td>
            <td className={NUMBER_CELL}>
              <FigureLink href={accountHref(account.accountId)}>
                {fmt.amount(account.balanceMinor, { currency: account.currency })}
              </FigureLink>
            </td>
            <td className="py-2 pl-3 text-right">
              <UnpledgeButton mortgageId={mortgageId} account={account} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
