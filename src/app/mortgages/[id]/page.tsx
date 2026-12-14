import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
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
  listTrancheCandidates,
  RATE_TYPE_LABELS,
  type MortgageSummary,
  type TrancheSummary,
} from '@/server/services/mortgages';
import { AddTrancheForm, RenameMortgageForm } from '../mortgage-forms';
import { MORTGAGES_PATH, timeLeftLabel } from '../view';

export const metadata: Metadata = { title: 'Mortgage · Finance Manager' };

interface MortgagePageProps {
  params: Promise<{ id: string }>;
}

async function loadSummary(id: string, date: string): Promise<MortgageSummary> {
  try {
    return await getMortgageSummary(await getServiceContext(), id, { date });
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

const CELL = 'px-3 py-2 text-left font-medium';
const NUMBER_CELL = 'px-3 py-2 text-right tabular-nums';

/**
 * The Mortgage page (GLOSSARY: Mortgage page): each Tranche with its balance, rate type, rate,
 * Maturity date and time left today, and the Mortgage's Outstanding balance.
 */
export default async function MortgagePage({ params }: MortgagePageProps) {
  const { id } = await params;
  const today = swissToday();
  const summary = await loadSummary(id, today);
  const ctx = await getServiceContext();
  const [candidates, fmt] = await Promise.all([listTrancheCandidates(ctx), getFormatter()]);

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href={MORTGAGES_PATH} className="text-sm text-muted hover:underline">
          ← Mortgages
        </Link>
        <h1 className={PAGE_TITLE_CLASS}>{summary.name}</h1>
      </div>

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
            <tr key={tranche.accountId}>
              <td className="px-3 py-2">
                <Link
                  href={`/accounts/${tranche.accountId}`}
                  className="font-medium underline hover:no-underline"
                >
                  {tranche.accountName}
                </Link>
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
