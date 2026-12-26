import { BackLink } from '@/components/links';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DrillTable } from '@/app/drill/drill-table';
import { presetLabel } from '@/lib/analytics/period';
import { plural } from '@/lib/reporting/drill-summary';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { readOnce, titled } from '@/server/page-metadata';
import { NotFoundError } from '@/server/services/errors';
import { BASE_CURRENCY } from '@/lib/currency';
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

/** What each figure of the Mortgage page is called on its Drill-down. */
const FIGURE_LABELS: Record<MortgageFigure, string> = {
  principalRepayments: 'Principal repayments',
  indirectAmortisation: 'Indirect amortisation',
  mortgageInterest: 'Mortgage interest',
};

const loadDrill = readOnce(async function loadDrill(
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
});

/** "Mortgage interest · Fixed 2027": the figure, and what it is of. */
function drillTitle({ figure, tranche, pledged, period }: MortgageDrill): string {
  return `${FIGURE_LABELS[figure]} · ${tranche?.name ?? pledged?.accountName ?? period.name}`;
}

interface MortgageDrillPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<MortgageParams>;
}

export async function generateMetadata({
  params,
  searchParams,
}: MortgageDrillPageProps): Promise<Metadata> {
  const { id } = await params;
  return titled(drillTitle(await loadDrill(id, mortgageDrillOf(await searchParams), swissToday())));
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
  const { period, chfAmountMinor, transactions } = drill;

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title={drillTitle(drill)}
        back={<BackLink href={mortgagePeriodHref(id, period.preset)} place={period.name} />}
      />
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
