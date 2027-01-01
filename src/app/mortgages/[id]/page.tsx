import { presetDates, type PeriodPreset } from '@/lib/analytics/period';
import { loadDataStart } from '@/server/services/analytics/data-start';
import { PeriodDates } from '@/components/period-dates';
import { openingPageLink } from '@/components/opening-page-link';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PeriodPendingProvider, PeriodPendingRegion } from '@/app/analytics/period-pending';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { EditButton } from '@/components/edit-button';
import { EditDrawer } from '@/components/edit-drawer';
import {
  BADGE_CLASS,
  SECTION_TITLE_CLASS,
  TEXT_LINK_CLASS,
  ROW_LINK_CLASS,
} from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import { editHref } from '@/lib/edit-param';
import { realEstatePath } from '@/lib/real-estate/links';
import { openingPageOf } from '@/lib/reporting/drill-origin';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { namedMetadata } from '@/server/page-metadata';
import { NotFoundError } from '@/server/services/errors';
import { swissToday } from '@/server/services/fx/dates';
import {
  getMortgage,
  getMortgageSummary,
  listPledgeCandidates,
  listTrancheCandidates,
  readMortgageOverPeriod,
  type MortgageSummary,
  type PledgeCandidate,
  type PledgedSummary,
} from '@/server/services/mortgages';
import { listRealEstate } from '@/server/services/real-estate';
import {
  AddTrancheForm,
  DeleteMortgageButton,
  EditMortgageForm,
  PledgeForm,
  UnpledgeButton,
} from '../mortgage-forms';
import { mortgagePath, mortgagePeriodHref, mortgagePeriodOf, type MortgageParams } from '../view';
import { MortgageFigures } from './key-figures';
import { MortgagePeriodControl } from './mortgage-period-control';
import { PeriodBreakdown, PeriodSection } from './period-section';
import {
  DATA_HEAD_CLASS,
  DATA_NUMBER_CLASS,
  DATA_NUMBER_HEAD_CLASS,
} from '@/components/data-table';
import { TrancheTimeline } from './tranche-timeline';
import { NavTransition } from '@/components/nav-transition';

export async function generateMetadata({ params }: MortgagePageProps): Promise<Metadata> {
  const { id } = await params;
  return namedMetadata(async () => (await getMortgage(await getServiceContext(), id)).name);
}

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
 * the Pledged 3a Accounts, then each Tranche's and Pledged 3a's figures over the Period. The Mortgage
 * is edited from its header, a Tranche from its row (ADR-0058); a Tranche is added from the Add button,
 * in the Add drawer (`?add=tranche`, ADR-0046), the Mortgage fixed.
 */
export default async function MortgagePage({ params, searchParams }: MortgagePageProps) {
  const { id } = await params;
  const query = await searchParams;
  const preset = mortgagePeriodOf(query);
  const today = swissToday();
  const ctx = await getServiceContext();
  // All read at once, keyed by the id: a missing Mortgage turns into the 404 page.
  const [summary, period, trancheCandidates, pledgeCandidates, realEstate, dataStart, fmt] =
    await orNotFound(
      Promise.all([
        getMortgageSummary(ctx, id, { date: today }),
        readMortgageOverPeriod(ctx, id, { preset, today }),
        listTrancheCandidates(ctx, id),
        listPledgeCandidates(ctx),
        listRealEstate(ctx, { date: today }),
        loadDataStart(ctx),
        getFormatter(),
      ]),
    );

  const dates = presetDates(today, dataStart.firstTransaction, fmt.date);

  return (
    <NavTransition>
      <PeriodPendingProvider>
        <section className="flex flex-col gap-6">
          <PageHeader
            title={summary.name}
            back={openingPageLink(query)}
            context={
              <>
                <PeriodDates dates={dates[preset]} presetDates={dates} />
                <SecuredOn summary={summary} period={preset} />
              </>
            }
            // Keyed by Period, so More shows the Period read once a pick arrives.
            period={
              <MortgagePeriodControl
                key={preset}
                mortgageId={summary.id}
                period={preset}
                today={today}
                origin={openingPageOf(query)}
              />
            }
            secondary={
              <EditButton kind="mortgage" isInHeader label={`Edit ${summary.name}`}>
                Edit
              </EditButton>
            }
            primary={<AddButton choices={[{ kind: 'tranche', item: 'Tranche' }]} />}
          />
          <PeriodPendingRegion>
            <div className="flex flex-col gap-8">
              <MortgageFigures summary={summary} period={period} fmt={fmt} />
              <TrancheTimeline summary={summary} period={preset} fmt={fmt} />
              <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 gap-y-8 lg:grid-cols-2">
                <PeriodSection period={period} fmt={fmt} />
                <PledgedSection summary={summary} candidates={pledgeCandidates} fmt={fmt} />
              </div>
              <PeriodBreakdown period={period} fmt={fmt} />
            </div>
          </PeriodPendingRegion>
          <EditDrawer
            kind="mortgage"
            title="Edit Mortgage"
            deletion={<DeleteMortgageButton mortgage={{ id: summary.id, name: summary.name }} />}
          >
            <EditMortgageForm
              mortgage={{
                id: summary.id,
                name: summary.name,
                realEstateId: summary.realEstate?.id ?? null,
              }}
              realEstate={realEstate}
            />
          </EditDrawer>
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

/** The Mortgage page over this Period with its Edit drawer open. */
function editMortgageHref(id: string, period: PeriodPreset): string {
  const { search } = new URL(mortgagePeriodHref(id, period), 'http://page');
  return editHref(mortgagePath(id), search, { kind: 'mortgage' });
}

/** The Real Estate the Mortgage is secured on, linked; or a prompt to choose one. */
function SecuredOn({ summary, period }: { summary: MortgageSummary; period: PeriodPreset }) {
  const { id, realEstate } = summary;
  if (realEstate === null) {
    return (
      <p className="flex flex-wrap items-center gap-2">
        <span className={BADGE_CLASS.warning}>No Real Estate</span>
        <Link href={editMortgageHref(id, period)} scroll={false} className={TEXT_LINK_CLASS}>
          Choose the Real Estate it is secured on
        </Link>
      </p>
    );
  }
  return (
    <p>
      Secured on{' '}
      <Link href={realEstatePath(realEstate.id)} className={`text-ink ${TEXT_LINK_CLASS}`}>
        {realEstate.name}
      </Link>
    </p>
  );
}

interface PledgedSectionProps {
  summary: MortgageSummary;
  /** The 3a Accounts pledged to no Mortgage yet. */
  candidates: readonly PledgeCandidate[];
  fmt: Formatter;
}

/** The 3a Accounts pledged to the Mortgage today, and the choice of another to pledge. */
function PledgedSection({ summary, candidates, fmt }: PledgedSectionProps) {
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
      <div className="pt-2">
        <PledgeForm mortgageId={summary.id} candidates={candidates} />
      </div>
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
          <th className={DATA_HEAD_CLASS}>3a Account</th>
          <th className={DATA_NUMBER_HEAD_CLASS}>Balance</th>
          <th className={DATA_HEAD_CLASS}>Actions</th>
        </tr>
      </thead>
      <tbody className="border-t border-rule [&>tr]:border-b [&>tr]:border-rule">
        {pledged.map((account) => (
          <tr key={account.accountId}>
            <td className="min-w-32 py-2 wrap-anywhere">
              <Link
                href={accountHref(account.accountId)}
                className={`font-medium ${ROW_LINK_CLASS}`}
              >
                {account.accountName}
              </Link>
              <span className="block text-xs text-muted">{account.bankName}</span>
            </td>
            <td className={`w-full ${DATA_NUMBER_CLASS}`}>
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
