import Link from 'next/link';
import { STATEMENT_HEADLINE_CLASS } from '@/components/surface';
import { periodDates } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import {
  PROFIT_AND_LOSS,
  type AnalyticsProfitAndLoss,
  type Pinnable,
  type ProfitAndLossRow,
  type ProfitAndLossRowId,
} from '@/server/services/analytics';
import { comparisonPeriod } from '@/server/services/analytics/comparison-period';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import { SectionCardPeriod } from './card-section';
import { FigureSparklineMark } from './figure-sparkline-mark';
import { ChangeLine } from './key-figure-change';
import { SectionCard, UnconvertedNote } from './section';

/** How a row reads: its rules and its weight. */
interface RowLook {
  row: string;
  weight: string;
}

const LINE: RowLook = { row: 'border-t border-rule', weight: 'font-normal' };
/** A row closing a part of the statement: set off by a stronger rule and in bold. */
const SUBTOTAL: RowLook = { row: 'border-t border-rule-strong', weight: 'font-semibold' };
/**
 * Net cash flow, the statement's foot: ruled above, double-ruled below as a ledger's total. The
 * style is double on every side, but a 1px rule can't split in two, so only the 3px foot does.
 */
const FOOT: RowLook = {
  row: 'border-t border-b-3 border-double border-rule-strong',
  weight: 'font-semibold',
};

const LOOKS: Record<ProfitAndLossRowId, RowLook> = {
  income: LINE,
  expense: LINE,
  profit: SUBTOTAL,
  capital: LINE,
  unclassified: LINE,
  netCashFlow: FOOT,
};

/**
 * A figure's cell: right-aligned on the rules, a wide gutter from the column before it, and no
 * inset at the right, so the last column ends flush with the rules.
 */
const FIGURE_CELL_CLASS = 'py-2.5 pl-6 text-right align-top whitespace-nowrap tabular-nums';

/**
 * The sparkline's column, between a row's label and its amount: from `sm` up only, so on a phone,
 * where the statement already scrolls sideways, it adds no width. The amounts say what it draws.
 */
const SPARKLINE_COLUMN_CLASS = 'hidden pl-6 sm:table-cell';

interface StatementRowProps {
  row: ProfitAndLossRow;
  fmt: Formatter;
  /** Whether the statement has a Comparison period column: the data reaches back to it. */
  hasComparison: boolean;
}

/**
 * A row's change against the Comparison period: its % alone (the amount when there is no %),
 * without the dates the column header already names; a muted "—" for a row without one.
 */
function ComparisonCell({ row, fmt }: Omit<StatementRowProps, 'hasComparison'>) {
  if (row.earlier === null || row.change === null) {
    return <td className={`${FIGURE_CELL_CLASS} text-muted`}>—</td>;
  }
  return (
    <td className={FIGURE_CELL_CLASS}>
      <ChangeLine change={row.change} fmt={fmt} isPercentOnly isLabelHidden />
    </td>
  );
}

/**
 * One row: its label (and what it leaves out), its amount opening what is behind it, then its
 * change against the Comparison period. The label's column takes the width the figures leave.
 */
function StatementRow({ row, fmt, hasComparison }: StatementRowProps) {
  const amount = fmt.amount(row.value, { currency: BASE_CURRENCY, isWhole: true });
  const { row: look, weight } = LOOKS[row.id];
  return (
    <tr className={look}>
      <th scope="row" className={`w-full py-2.5 text-left align-top ${weight}`}>
        {row.label}
        {row.unconverted > 0 && (
          <div className="font-normal">
            <UnconvertedNote count={row.unconverted} />
          </div>
        )}
      </th>
      <td className={`${SPARKLINE_COLUMN_CLASS} py-2.5 align-top`}>
        <FigureSparklineMark points={row.sparkline} size="row" />
      </td>
      <td className={`${FIGURE_CELL_CLASS} ${weight}`}>
        <Link
          href={row.href}
          aria-label={`${row.label}: ${amount}`}
          className={`hover:underline ${row.value < 0 ? 'text-negative' : ''}`}
        >
          {amount}
        </Link>
      </td>
      {hasComparison && <ComparisonCell row={row} fmt={fmt} />}
    </tr>
  );
}

interface StatementHeadlineProps {
  /** The statement's foot: Net cash flow. */
  row: ProfitAndLossRow;
  fmt: Formatter;
}

/**
 * What the statement comes to, set above it at display size: Net cash flow, opening its
 * Transactions, then its change against the Comparison period with the dates it is compared with.
 * The double-ruled foot row below still closes the ledger; this is the figure to read first.
 */
function StatementHeadline({ row, fmt }: StatementHeadlineProps) {
  const amount = fmt.amount(row.value, { currency: BASE_CURRENCY, isWhole: true });
  return (
    <div className="flex min-w-0 flex-col gap-2 pb-6">
      <p className="text-sm font-medium text-ink-soft">{row.label}</p>
      <Link
        href={row.href}
        aria-label={`${row.label}: ${amount}`}
        className={`${STATEMENT_HEADLINE_CLASS} self-start hover:underline ${row.value < 0 ? 'text-negative' : ''}`}
      >
        {amount}
      </Link>
      {row.change && <ChangeLine change={row.change} fmt={fmt} />}
    </div>
  );
}

interface ProfitAndLossSectionProps {
  profitAndLoss: Promise<Pinnable<AnalyticsProfitAndLoss>>;
  fmt: Formatter;
}

/**
 * Analytics' Profit and loss, once it arrives (GLOSSARY: Profit and loss): the page's spine, its
 * Net cash flow at display size over the Period's statement, ruled as a ledger with no tile around
 * it, a row per figure from Income down to Net cash flow, double-ruled at its foot, each with its
 * sparkline across the Period's intervals from `sm` up. Expense reads positive; each amount opens the Transactions behind it. Beside it, when the Account data
 * reaches back that far, each row's % change against the Comparison period, which opens the
 * Transactions of both stretches. Its header holds its Card Period (GLOSSARY): pinned,
 * the statement reads over its own preset and compares with that preset's Comparison period.
 */
export async function ProfitAndLossSection({ profitAndLoss, fmt }: ProfitAndLossSectionProps) {
  const { rows, reading, isPinned } = await profitAndLoss;
  const hasComparison = rows.some((row) => row.change !== null);
  const dates = { from: reading.from, to: reading.to };
  const periodWords = periodDates(dates);
  const foot = rows.find((row) => row.id === 'netCashFlow');
  return (
    <SectionCard
      name={PROFIT_AND_LOSS}
      frame="ledger"
      titleAside={
        <SectionCardPeriod
          name={PROFIT_AND_LOSS}
          section="profit-and-loss"
          reading={reading}
          isPinned={isPinned}
        />
      }
    >
      {foot && <StatementHeadline row={foot} fmt={fmt} />}
      {/* Large amounts and changes don't wrap: on a phone the statement scrolls on its own, not the page. */}
      <div className="min-w-0 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">
            {PROFIT_AND_LOSS}, {periodWords}
          </caption>
          {hasComparison && (
            <thead>
              <tr className="text-muted">
                <td />
                <td className={SPARKLINE_COLUMN_CLASS} />
                <th scope="col" className="pb-1.5 pl-6 text-right font-normal sm:whitespace-nowrap">
                  {periodWords}
                </th>
                <th scope="col" className="pb-1.5 pl-6 text-right font-normal sm:whitespace-nowrap">
                  <span className="sr-only">Compared with </span>
                  {periodDates(comparisonPeriod(reading.period, dates))}
                </th>
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((row) => (
              <StatementRow key={row.id} row={row} fmt={fmt} hasComparison={hasComparison} />
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}
