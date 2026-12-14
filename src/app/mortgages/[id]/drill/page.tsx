import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackTo, DrillTable } from '@/app/drill/drill-table';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { presetLabel } from '@/lib/analytics/period';
import { plural } from '@/lib/reporting/drill-summary';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { NotFoundError } from '@/server/services/errors';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import { swissToday } from '@/server/services/fx/dates';
import {
  listMortgageDrill,
  type MortgageDrill,
  type MortgageFigure,
} from '@/server/services/mortgages';
import {
  mortgageDrillOf,
  mortgagePeriodHref,
  type MortgageDrillRef,
  type MortgageParams,
} from '../../view';

export const metadata: Metadata = { title: 'Drill-down · Finance Manager' };

/** What each figure of the Mortgage page is called on its Drill-down. */
const FIGURE_LABELS: Record<MortgageFigure, string> = {
  principalRepayments: 'Principal repayments',
  indirectAmortisation: 'Indirect amortisation',
  mortgageInterest: 'Mortgage interest',
};

async function loadDrill(
  id: string,
  ref: MortgageDrillRef | null,
  today: string,
): Promise<MortgageDrill> {
  if (!ref) notFound();
  try {
    return await listMortgageDrill(await getServiceContext(), id, {
      preset: ref.period,
      today,
      figure: ref.figure,
      trancheId: ref.trancheId,
      pledgedId: ref.pledgedId,
    });
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

interface MortgageDrillPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<MortgageParams>;
}

/**
 * A Mortgage figure's Drill-down (GLOSSARY: Drill-down): the Transactions behind one figure of
 * the Mortgage page, for one Tranche, one Pledged 3a or the whole Mortgage, over the page's Period, with the
 * way back to the page as it was left.
 */
export default async function MortgageDrillPage({ params, searchParams }: MortgageDrillPageProps) {
  const { id } = await params;
  const ref = mortgageDrillOf(await searchParams);
  const today = swissToday();
  const [drill, fmt] = await Promise.all([loadDrill(id, ref, today), getFormatter()]);
  const { period, tranche, pledged, chfAmountMinor, transactions } = drill;
  const subject = tranche?.name ?? pledged?.accountName ?? period.name;

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className={PAGE_TITLE_CLASS}>
          {FIGURE_LABELS[drill.figure]} · {subject}
        </h1>
        <BackTo href={mortgagePeriodHref(id, period.preset)} label={`Back to ${period.name}`} />
      </div>
      <p role="status" className="text-lg text-ink tabular-nums">
        {plural(transactions.length, 'Transaction')}
        {chfAmountMinor !== null && ` · ${fmt.amount(chfAmountMinor, { currency: BASE_CURRENCY })}`}
        {' · '}
        {presetLabel(period.preset, period.to)}
      </p>
      {/* Newest first: a Transfer's receiving side on a Tranche or a Pledged 3a, or the debit paying interest. */}
      <DrillTable transactions={transactions} fmt={fmt} />
    </section>
  );
}
