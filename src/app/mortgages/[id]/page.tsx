import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PeriodPendingProvider, PeriodPendingRegion } from '@/app/analytics/period-pending';
import { FigureLink } from '@/app/analytics/card/figure-link';
import {
  BADGE_CLASS,
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  PAGE_TITLE_CLASS,
  SECTION_TITLE_CLASS,
  SMALL_BUTTON_CLASS,
} from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import { realEstatePath } from '@/lib/real-estate/links';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { NotFoundError } from '@/server/services/errors';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import { swissToday } from '@/server/services/fx/dates';
import {
  getMortgageSummary,
  listPledgeCandidates,
  listTrancheCandidates,
  RATE_TYPE_LABELS,
  readMortgageOverPeriod,
  type MortgagePeriod,
  type MortgageSummary,
  type NotInTranche,
  type PledgedSummary,
  type TrancheCandidate,
  type PledgeCandidate,
  type TrancheSummary,
} from '@/server/services/mortgages';
import { listRealEstate, type RealEstate } from '@/server/services/real-estate';
import type { PeriodPreset } from '@/lib/analytics/period';
import {
  AddTrancheForm,
  ChangeRealEstateForm,
  EditTrancheTermsForm,
  PledgeForm,
  RenameMortgageForm,
  UnpledgeButton,
} from '../mortgage-forms';
import { MORTGAGES_PATH, mortgagePeriodOf, timeLeftLabel, type MortgageParams } from '../view';
import { MortgagePeriodControl } from './mortgage-period-control';
import { PeriodSection } from './period-section';
import { ContractRate, HEAD_CELL, NUMBER_CELL, NUMBER_HEAD_CELL } from './table-cells';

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

async function loadMortgage(
  id: string,
  today: string,
  preset: PeriodPreset,
): Promise<[MortgageSummary, MortgagePeriod]> {
  const ctx = await getServiceContext();
  return orNotFound(
    Promise.all([
      getMortgageSummary(ctx, id, { date: today }),
      readMortgageOverPeriod(ctx, id, { preset, today }),
    ]),
  );
}

/**
 * The Mortgage page (GLOSSARY: Mortgage page): each Tranche with its balance, rate type, rate,
 * Maturity date and time left today (a Tranche repaid to zero marked closed), the Mortgage's
 * Outstanding balance and Net debt, and its Pledged 3a Accounts; then, over the page's own Period
 * (`?period=`, Last 12 months when absent), its Debt reduction: Principal repayments and
 * Indirect amortisation, shown apart.
 */
export default async function MortgagePage({ params, searchParams }: MortgagePageProps) {
  const { id } = await params;
  const preset = mortgagePeriodOf(await searchParams);
  const today = swissToday();
  const [summary, period] = await loadMortgage(id, today, preset);
  const ctx = await getServiceContext();
  const [candidates, pledgeCandidates, realEstate, fmt] = await Promise.all([
    listTrancheCandidates(ctx, summary.id),
    listPledgeCandidates(ctx),
    listRealEstate(ctx, { date: today }),
    getFormatter(),
  ]);

  return (
    <PeriodPendingProvider>
      <section className="flex flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
          <div className="flex flex-col gap-1">
            <Link href={MORTGAGES_PATH} className="text-sm text-muted hover:underline">
              ← Mortgages
            </Link>
            <h1 className={PAGE_TITLE_CLASS}>{summary.name}</h1>
            <SecuredOn realEstate={summary.realEstate} />
          </div>
          {/* Keyed by Period, so More shows the Period read once a pick arrives. */}
          <MortgagePeriodControl
            key={preset}
            mortgageId={summary.id}
            period={preset}
            today={today}
          />
        </header>
        <HeadlineFigures summary={summary} fmt={fmt} />
        <TranchesSection summary={summary} fmt={fmt} />
        <PledgedSection summary={summary} candidates={pledgeCandidates} fmt={fmt} />
        <PeriodPendingRegion>
          <PeriodSection period={period} fmt={fmt} />
        </PeriodPendingRegion>
        <ManageSections summary={summary} candidates={candidates} realEstate={realEstate} />
      </section>
    </PeriodPendingProvider>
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

interface HeadlineFigureProps {
  id: string;
  label: string;
  amountMinor: number | null;
  /** Where the figure's parts are listed. */
  href: string;
  /** Said under the figure. */
  note: string | null;
  fmt: Formatter;
}

/** One of the Mortgage's headline figures in CHF, linking to the balances it sums. */
function HeadlineFigure({ id, label, amountMinor, href, note, fmt }: HeadlineFigureProps) {
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-1">
      <span id={id} className={GROUP_LABEL_CLASS}>
        {label}
      </span>
      <span className={HEADLINE_AMOUNT_CLASS}>
        {amountMinor === null ? (
          <span className="text-muted">—</span>
        ) : (
          <FigureLink href={href}>
            {fmt.amount(amountMinor, { currency: BASE_CURRENCY })}
          </FigureLink>
        )}
      </span>
      {note && <span className="text-sm text-muted">{note}</span>}
    </div>
  );
}

interface SummaryProps {
  summary: MortgageSummary;
  fmt: Formatter;
}

/** The Outstanding balance, linking to the Tranches, and the Net debt, to the Pledged 3a. */
function HeadlineFigures({ summary, fmt }: SummaryProps) {
  return (
    <div className="flex flex-wrap gap-x-10 gap-y-4">
      <HeadlineFigure
        id="outstanding-balance"
        label="Outstanding balance"
        amountMinor={summary.outstandingBalanceMinor}
        href="#tranches"
        note={
          summary.outstandingBalanceMinor === null
            ? `No FX rate yet to convert every loan Account to ${BASE_CURRENCY}.`
            : null
        }
        fmt={fmt}
      />
      <HeadlineFigure
        id="net-debt"
        label="Net debt"
        amountMinor={summary.netDebtMinor}
        href="#pledged"
        note={
          summary.netDebtMinor === null
            ? `No FX rate yet to convert every balance to ${BASE_CURRENCY}.`
            : 'Outstanding balance less the Pledged 3a balances.'
        }
        fmt={fmt}
      />
    </div>
  );
}

/** The Tranches today, and a form to edit each one's terms. */
function TranchesSection({ summary, fmt }: SummaryProps) {
  return (
    <section aria-labelledby="tranches" className="flex flex-col gap-2">
      <h2 id="tranches" className={SECTION_TITLE_CLASS}>
        Tranches
      </h2>
      {summary.tranches.length === 0 ? (
        <p className="text-sm text-muted">No Tranche yet. Add one below.</p>
      ) : (
        <>
          <TrancheTable summary={summary} fmt={fmt} />
          <EditTermsList mortgageId={summary.id} tranches={summary.tranches} />
        </>
      )}
    </section>
  );
}

interface EditTermsListProps {
  mortgageId: string;
  tranches: readonly TrancheSummary[];
}

/** Each Tranche's terms, opened one at a time to edit. */
function EditTermsList({ mortgageId, tranches }: EditTermsListProps) {
  return (
    <div className="flex flex-col gap-2">
      {tranches.map((tranche) => (
        <details key={tranche.id} className="group">
          <summary
            className={`${SMALL_BUTTON_CLASS} inline-block cursor-pointer list-none group-open:bg-sunken`}
          >
            Edit {tranche.name} terms
          </summary>
          <div className="mt-3 max-w-2xl">
            <EditTrancheTermsForm mortgageId={mortgageId} tranche={tranche} />
          </div>
        </details>
      ))}
    </div>
  );
}

interface PledgedSectionProps extends SummaryProps {
  candidates: readonly PledgeCandidate[];
}

/** The 3a Accounts pledged to the Mortgage, and a form to pledge another. */
function PledgedSection({ summary, candidates, fmt }: PledgedSectionProps) {
  return (
    <section aria-labelledby="pledged" className="flex flex-col gap-2">
      <h2 id="pledged" className={SECTION_TITLE_CLASS}>
        Pledged 3a
      </h2>
      {summary.pledged.length === 0 ? (
        <p className="text-sm text-muted">No 3a pledged to this Mortgage.</p>
      ) : (
        <PledgedTable mortgageId={summary.id} pledged={summary.pledged} fmt={fmt} />
      )}
      <PledgeForm mortgageId={summary.id} candidates={candidates} />
    </section>
  );
}

interface ManageSectionsProps {
  summary: MortgageSummary;
  candidates: readonly TrancheCandidate[];
  realEstate: readonly RealEstate[];
}

/** Adding a Tranche, choosing the Real Estate and renaming the Mortgage. */
function ManageSections({ summary, candidates, realEstate }: ManageSectionsProps) {
  return (
    <>
      <section aria-labelledby="add-tranche" className="flex max-w-2xl flex-col gap-2">
        <h2 id="add-tranche" className={SECTION_TITLE_CLASS}>
          Add a Tranche
        </h2>
        <AddTrancheForm
          mortgageId={summary.id}
          candidates={candidates}
          tranches={summary.tranches}
        />
      </section>
      <section
        aria-labelledby="real-estate-of-mortgage"
        className="flex scroll-mt-4 flex-col gap-2"
      >
        <h2 id="real-estate-of-mortgage" className={SECTION_TITLE_CLASS}>
          Real Estate
        </h2>
        <ChangeRealEstateForm
          mortgageId={summary.id}
          currentId={summary.realEstate?.id ?? null}
          realEstate={realEstate}
        />
      </section>
      <section aria-labelledby="rename" className="flex flex-col gap-2">
        <h2 id="rename" className={SECTION_TITLE_CLASS}>
          Rename
        </h2>
        <RenameMortgageForm mortgage={{ id: summary.id, name: summary.name }} />
      </section>
    </>
  );
}

/**
 * The Tranches on the summary's date, and under them what of their loan Accounts' balances no
 * Tranche accounts for (ADR-0043), so the rows add up to the Outstanding balance.
 */
function TrancheTable({ summary, fmt }: SummaryProps) {
  return (
    <div className={`${CARD_CLASS} overflow-x-auto`}>
      <table aria-label="Tranches" className="w-full text-sm">
        <thead className="border-b border-rule">
          <tr>
            <th className={HEAD_CELL}>Tranche</th>
            <th className={NUMBER_HEAD_CELL}>Balance</th>
            <th className={HEAD_CELL}>Rate type</th>
            <th className={NUMBER_HEAD_CELL}>Rate</th>
            <th className={HEAD_CELL}>Maturity date</th>
            <th className={HEAD_CELL}>Time left</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {summary.tranches.map((tranche) => (
            <TrancheRow key={tranche.id} tranche={tranche} date={summary.date} fmt={fmt} />
          ))}
          {summary.notInTranche.map((rest) => (
            <NotInTrancheRow key={rest.accountId} rest={rest} fmt={fmt} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface TrancheRowProps {
  tranche: TrancheSummary;
  date: string;
  fmt: Formatter;
}

/** A Tranche today; a closed one (repaid, or Refinanced) stays listed with its past terms, muted. */
function TrancheRow({ tranche, date, fmt }: TrancheRowProps) {
  return (
    <tr className={tranche.isClosed ? 'text-muted' : undefined}>
      <td className="px-3 py-2">
        <span className="flex items-center gap-1.5">
          <Link
            href={accountHref(tranche.accountId)}
            className="font-medium underline hover:no-underline"
          >
            {tranche.name}
          </Link>
          {tranche.isClosed && <span className={BADGE_CLASS.neutral}>Closed</span>}
        </span>
        <span className="block text-xs text-muted">{tranche.bankName}</span>
      </td>
      <td className={NUMBER_CELL}>
        <FigureLink href={accountHref(tranche.accountId)}>
          {fmt.amount(tranche.balanceMinor, { currency: tranche.currency })}
        </FigureLink>
      </td>
      <td className="px-3 py-2">{RATE_TYPE_LABELS[tranche.rateType]}</td>
      <td className={NUMBER_CELL}>
        <ContractRate tranche={tranche} fmt={fmt} />
      </td>
      <td className="px-3 py-2 tabular-nums">
        {tranche.maturityDate ? (
          fmt.date(tranche.maturityDate)
        ) : (
          <span className="text-muted">—</span>
        )}
      </td>
      <td className="px-3 py-2">{timeLeftLabel(tranche, date)}</td>
    </tr>
  );
}

/** What a loan Account owes, or is owed, beyond its Tranches: linking to the Account. */
function NotInTrancheRow({ rest, fmt }: { rest: NotInTranche; fmt: Formatter }) {
  return (
    <tr>
      <td className="px-3 py-2">
        <span className="font-medium">Not in any Tranche</span>
        <span className="block text-xs text-muted">
          {rest.accountName} · {rest.bankName}
        </span>
      </td>
      <td className={NUMBER_CELL}>
        <FigureLink href={accountHref(rest.accountId)}>
          {fmt.amount(rest.balanceMinor, { currency: rest.currency })}
        </FigureLink>
      </td>
      <td className="px-3 py-2 text-muted" colSpan={4}>
        Name the Tranche each repayment is for, or check the amounts borrowed.
      </td>
    </tr>
  );
}

interface PledgedTableProps {
  mortgageId: string;
  pledged: readonly PledgedSummary[];
  fmt: Formatter;
}

function PledgedTable({ mortgageId, pledged, fmt }: PledgedTableProps) {
  return (
    <div className={`${CARD_CLASS} overflow-x-auto`}>
      <table aria-label="Pledged 3a" className="w-full text-sm">
        <thead className="border-b border-rule">
          <tr>
            <th className={HEAD_CELL}>3a Account</th>
            <th className={NUMBER_HEAD_CELL}>Balance</th>
            <th className={HEAD_CELL}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {pledged.map((account) => (
            <tr key={account.accountId}>
              <td className="px-3 py-2">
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
              <td className="px-3 py-2 text-right">
                <UnpledgeButton mortgageId={mortgageId} account={account} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
