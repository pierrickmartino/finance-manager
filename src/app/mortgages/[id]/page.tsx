import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PeriodPendingProvider, PeriodPendingRegion } from '@/app/analytics/period-pending';
import {
  BADGE_CLASS,
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  PAGE_TITLE_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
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
  type PledgedSummary,
  type TrancheSummary,
} from '@/server/services/mortgages';
import type { PeriodPreset } from '@/lib/analytics/period';
import { AddTrancheForm, PledgeForm, RenameMortgageForm, UnpledgeButton } from '../mortgage-forms';
import { MORTGAGES_PATH, mortgagePeriodOf, timeLeftLabel, type MortgageParams } from '../view';
import { MortgagePeriodControl } from './mortgage-period-control';
import { PeriodSection } from './period-section';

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

const CELL = 'px-3 py-2 text-left font-medium';
const NUMBER_CELL = 'px-3 py-2 text-right tabular-nums';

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
  const [candidates, pledgeCandidates, fmt] = await Promise.all([
    listTrancheCandidates(ctx),
    listPledgeCandidates(ctx),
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
          </div>
          {/* Keyed by Period, so More shows the Period read once a pick arrives. */}
          <MortgagePeriodControl
            key={preset}
            mortgageId={summary.id}
            period={preset}
            today={today}
          />
        </header>

        <div className="flex flex-wrap gap-x-10 gap-y-4">
          <div role="group" aria-labelledby="outstanding-balance" className="flex flex-col gap-1">
            <span id="outstanding-balance" className={GROUP_LABEL_CLASS}>
              Outstanding balance
            </span>
            <span className={HEADLINE_AMOUNT_CLASS}>
              {summary.outstandingBalanceMinor === null ? (
                <span className="text-muted">—</span>
              ) : (
                fmt.amount(summary.outstandingBalanceMinor, { currency: BASE_CURRENCY })
              )}
            </span>
            {summary.outstandingBalanceMinor === null && (
              <span className="text-sm text-muted">
                No FX rate yet to convert every Tranche to {BASE_CURRENCY}.
              </span>
            )}
          </div>
          <div role="group" aria-labelledby="net-debt" className="flex flex-col gap-1">
            <span id="net-debt" className={GROUP_LABEL_CLASS}>
              Net debt
            </span>
            <span className={HEADLINE_AMOUNT_CLASS}>
              {summary.netDebtMinor === null ? (
                <span className="text-muted">—</span>
              ) : (
                fmt.amount(summary.netDebtMinor, { currency: BASE_CURRENCY })
              )}
            </span>
            <span className="text-sm text-muted">
              {summary.netDebtMinor === null
                ? `No FX rate yet to convert every balance to ${BASE_CURRENCY}.`
                : 'Outstanding balance less the Pledged 3a balances.'}
            </span>
          </div>
        </div>

        <section aria-labelledby="tranches" className="flex flex-col gap-2">
          <h2 id="tranches" className={SECTION_TITLE_CLASS}>
            Tranches
          </h2>
          {summary.tranches.length === 0 ? (
            <p className="text-sm text-muted">No Tranche yet. Add a loan Account below.</p>
          ) : (
            <TrancheTable tranches={summary.tranches} date={summary.date} fmt={fmt} />
          )}
        </section>

        <section aria-labelledby="pledged" className="flex flex-col gap-2">
          <h2 id="pledged" className={SECTION_TITLE_CLASS}>
            Pledged 3a
          </h2>
          {summary.pledged.length === 0 ? (
            <p className="text-sm text-muted">No 3a pledged to this Mortgage.</p>
          ) : (
            <PledgedTable mortgageId={summary.id} pledged={summary.pledged} fmt={fmt} />
          )}
          <PledgeForm mortgageId={summary.id} candidates={pledgeCandidates} />
        </section>

        <PeriodPendingRegion>
          <PeriodSection period={period} fmt={fmt} />
        </PeriodPendingRegion>

        <section aria-labelledby="add-tranche" className="flex max-w-2xl flex-col gap-2">
          <h2 id="add-tranche" className={SECTION_TITLE_CLASS}>
            Add a Tranche
          </h2>
          <AddTrancheForm mortgageId={summary.id} candidates={candidates} />
        </section>

        <section aria-labelledby="rename" className="flex flex-col gap-2">
          <h2 id="rename" className={SECTION_TITLE_CLASS}>
            Rename
          </h2>
          <RenameMortgageForm mortgage={{ id: summary.id, name: summary.name }} />
        </section>
      </section>
    </PeriodPendingProvider>
  );
}

interface TrancheTableProps {
  tranches: readonly TrancheSummary[];
  date: string;
  fmt: Formatter;
}

function TrancheTable({ tranches, date, fmt }: TrancheTableProps) {
  return (
    <div className={`${CARD_CLASS} overflow-x-auto`}>
      <table aria-label="Tranches" className="w-full text-sm">
        <thead className="border-b border-rule text-muted">
          <tr>
            <th className={CELL}>Tranche</th>
            <th className={`${CELL} text-right`}>Balance</th>
            <th className={CELL}>Rate type</th>
            <th className={`${CELL} text-right`}>Rate</th>
            <th className={CELL}>Maturity date</th>
            <th className={CELL}>Time left</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {tranches.map((tranche) => (
            // A closed Tranche (repaid, or Refinanced) stays listed with its past terms, muted.
            <tr key={tranche.accountId} className={tranche.isClosed ? 'text-muted' : undefined}>
              <td className="px-3 py-2">
                <span className="flex items-center gap-1.5">
                  <Link
                    href={`/accounts/${tranche.accountId}`}
                    className="font-medium underline hover:no-underline"
                  >
                    {tranche.accountName}
                  </Link>
                  {tranche.isClosed && <span className={BADGE_CLASS.neutral}>Closed</span>}
                </span>
                <span className="block text-xs text-muted">{tranche.bankName}</span>
              </td>
              <td className={NUMBER_CELL}>
                {fmt.amount(tranche.balanceMinor, { currency: tranche.currency })}
              </td>
              <td className="px-3 py-2">{RATE_TYPE_LABELS[tranche.rateType]}</td>
              <td className={NUMBER_CELL}>
                {tranche.rateType === 'saron' ? 'SARON + ' : ''}
                {fmt.amount(tranche.rateBasisPoints)}%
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
          ))}
        </tbody>
      </table>
    </div>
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
        <thead className="border-b border-rule text-muted">
          <tr>
            <th className={CELL}>3a Account</th>
            <th className={`${CELL} text-right`}>Balance</th>
            <th className={CELL}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {pledged.map((account) => (
            <tr key={account.accountId}>
              <td className="px-3 py-2">
                <Link
                  href={`/accounts/${account.accountId}`}
                  className="font-medium underline hover:no-underline"
                >
                  {account.accountName}
                </Link>
                <span className="block text-xs text-muted">{account.bankName}</span>
              </td>
              <td className={NUMBER_CELL}>
                {fmt.amount(account.balanceMinor, { currency: account.currency })}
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
