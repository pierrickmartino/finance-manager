import { Icon } from '@/components/app-shell/icon';
import { Fragment } from 'react';
import Link from 'next/link';
import { STATEMENT_HEADLINE_CLASS, ROW_LINK_CLASS } from '@/components/surface';
import { periodDates } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import {
  PROFIT_AND_LOSS,
  type AnalyticsProfitAndLoss,
  type Pinnable,
  type ProfitAndLossPart,
  type ProfitAndLossRow,
  type ProfitAndLossRowId,
} from '@/server/services/analytics';
import { comparisonPeriod } from '@/server/services/analytics/comparison-period';
import { BASE_CURRENCY } from '@/lib/currency';
import { SectionCardPeriod } from './card-section';
import { FIGURE_LINK_CLASS } from './card/figure-link';
import { FigureSparklineMark } from './figure-sparkline-mark';
import { ChangeLine, ChangePercent } from './key-figure-change';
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
 * The change in Net worth, the statement's foot: ruled above, double-ruled below as a ledger's total. The
 * style is double on every side, but a 1px rule can't split in two, so only the 3px foot does.
 */
const FOOT: RowLook = {
  row: 'border-t border-b-3 border-double border-rule-strong',
  weight: 'font-semibold',
};

/** How each row enters the arithmetic, read down: what is taken off, added, and what it comes to. */
const OPERATORS: Record<ProfitAndLossRowId, string> = {
  income: '',
  expense: '−',
  profit: '=',
  capital: '+',
  unclassified: '+',
  netCashFlow: '=',
  fxEffect: '+',
  valuationEffect: '+',
  otherBalanceChanges: '+',
  netWorthChange: '=',
};

const LOOKS: Record<ProfitAndLossRowId, RowLook> = {
  income: LINE,
  expense: LINE,
  profit: SUBTOTAL,
  capital: LINE,
  unclassified: LINE,
  // Net cash flow closes the flows; the bridge to Net worth carries on below it.
  netCashFlow: SUBTOTAL,
  fxEffect: LINE,
  valuationEffect: LINE,
  otherBalanceChanges: LINE,
  netWorthChange: FOOT,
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

/**
 * The Comparison period's amount: from `sm` up only. On a phone the change stays in view instead,
 * its spoken name carrying the amount it compares with (F29 of the Analytics critique).
 */
const EARLIER_COLUMN_CLASS = 'hidden sm:table-cell';

/**
 * Every amount runs to today, so the statement says so once, beside its headline (ADR-0015,
 * ADR-0016), and in each amount's spoken name.
 */
const TO_DATE = 'to date';

/** A row's amount as it is spoken: "Income: CHF 42,100 to date". */
const spokenAmount = (label: string, amount: string): string => `${label}: ${amount} ${TO_DATE}`;

interface StatementRowProps {
  row: ProfitAndLossRow;
  fmt: Formatter;
  /** Whether the statement has a Comparison period column: the data reaches back to it. */
  hasComparison: boolean;
  /** The Period's Transactions still Unclassified, which the Unclassified row offers to classify. */
  toClassify?: number;
  /** How many are Unclassified in all: what that page lists, said when it is more. */
  toClassifyInAll?: number;
}

/** The Unclassified page, where what is still Unclassified is classified (GLOSSARY: Unclassified). */
const UNCLASSIFIED_PAGE = '/unclassified';

/**
 * A row against the Comparison period, in two cells under the one header naming its dates: its
 * amount then (from `sm` up), and its change as a % (the amount when there is no %), which opens
 * the Transactions of both stretches; a muted "—" for a row without one.
 */
function ComparisonCells({ row, fmt }: Omit<StatementRowProps, 'hasComparison'>) {
  if (row.earlier === null || row.change === null) {
    return (
      <>
        <td aria-hidden className={`${FIGURE_CELL_CLASS} ${EARLIER_COLUMN_CLASS}`} />
        <td className={`${FIGURE_CELL_CLASS} pl-3 text-muted`}>—</td>
      </>
    );
  }
  return (
    <>
      <td
        className={`${FIGURE_CELL_CLASS} ${EARLIER_COLUMN_CLASS} ${row.earlier < 0 ? 'text-negative' : 'text-ink-soft'}`}
      >
        {fmt.amount(row.earlier, { currency: BASE_CURRENCY, isWhole: true })}
      </td>
      <td className={`${FIGURE_CELL_CLASS} pl-3`}>
        <ChangePercent change={row.change} fmt={fmt} />
      </td>
    </>
  );
}

interface RowPartProps {
  part: ProfitAndLossPart;
  money: (minor: number) => string;
}

/** A part of a row's amount, opening its own page when it has one. */
function RowPart({ part, money }: RowPartProps) {
  const text = `${part.label} ${money(part.value)}`;
  if (!part.href) return text;
  return (
    <Link href={part.href} className={FIGURE_LINK_CLASS}>
      {text}
    </Link>
  );
}

/**
 * One row: its label (and what it leaves out), its amount to date opening what is behind it, then
 * its amount over the Comparison period and the change. The label's column takes the width the figures leave.
 */
function StatementRow({
  row,
  fmt,
  hasComparison,
  toClassify = 0,
  toClassifyInAll = 0,
}: StatementRowProps) {
  const money = (minor: number) => fmt.amount(minor, { currency: BASE_CURRENCY, isWhole: true });
  const amount = money(row.value);
  const { row: look, weight } = LOOKS[row.id];
  return (
    <tr className={look}>
      <th scope="row" className={`w-full py-2.5 text-left align-top ${weight}`}>
        <span aria-hidden className="inline-block w-4 font-normal text-muted">
          {OPERATORS[row.id]}
        </span>
        {row.label}
        {row.parts.length > 0 && (
          <div className="pl-4 text-xs font-normal text-muted tabular-nums">
            {row.parts.map((part, index) => (
              <Fragment key={part.label}>
                {index > 0 && ' · '}
                <RowPart part={part} money={money} />
              </Fragment>
            ))}
          </div>
        )}
        {row.unconverted > 0 && (
          <div className="pl-4 font-normal">
            <UnconvertedNote
              count={row.unconverted}
              counted={row.kind === 'balance' ? 'Account' : 'Transaction'}
            />
          </div>
        )}
        {/* What the row counts can be acted on: the way to classify it. */}
        {row.id === 'unclassified' && toClassify > 0 && (
          <div className="pl-4 font-normal">
            <Link
              href={UNCLASSIFIED_PAGE}
              className={`touch-target inline-flex items-center gap-1 text-xs text-ink-soft ${ROW_LINK_CLASS}`}
            >
              {toClassify === 1 ? '1 Transaction' : `${toClassify} Transactions`} to classify
              {toClassifyInAll > toClassify && `, ${toClassifyInAll} in all`}
              <Icon name="arrowRight" className="size-4 shrink-0 text-muted" />
            </Link>
          </div>
        )}
      </th>
      <td className={`${SPARKLINE_COLUMN_CLASS} py-2.5 align-top`}>
        <FigureSparklineMark points={row.sparkline} size="row" />
      </td>
      <td className={`${FIGURE_CELL_CLASS} ${weight}`}>
        <Link
          href={row.href}
          aria-label={spokenAmount(row.label, amount)}
          className={`${FIGURE_LINK_CLASS} ${row.value < 0 ? 'text-negative' : ''}`}
        >
          {amount}
        </Link>
      </td>
      {hasComparison && <ComparisonCells row={row} fmt={fmt} />}
    </tr>
  );
}

interface StatementHeadlineProps {
  /** The statement's subtotal: Profit. */
  row: ProfitAndLossRow;
  fmt: Formatter;
  /** Why there is no change line, in its place; null when there is one or nothing to say. */
  comparisonNote: string | null;
}

/**
 * What the statement is about, set above it, under the Key figures' size: Profit to date, opening its
 * Transactions, then its change against the Comparison period, whose dates the statement's header
 * just below names. Net cash flow already leads the page as a Key figure, so the statement leads
 * with its own subject; Net cash flow still closes its flows, and the change in Net worth, its
 * double-ruled foot, the ledger.
 */
function StatementHeadline({ row, fmt, comparisonNote }: StatementHeadlineProps) {
  const amount = fmt.amount(row.value, { currency: BASE_CURRENCY, isWhole: true });
  return (
    <div className="flex min-w-0 flex-col gap-2 pb-6">
      <p className="text-sm font-medium text-ink-soft">{row.label}</p>
      <p className="flex flex-wrap items-baseline">
        <Link
          href={row.href}
          aria-label={spokenAmount(row.label, amount)}
          className={`${STATEMENT_HEADLINE_CLASS} ${FIGURE_LINK_CLASS} ${row.value < 0 ? 'text-negative' : ''}`}
        >
          {amount}
        </Link>
        <span aria-hidden className="ml-1.5 text-sm text-muted">
          {TO_DATE}
        </span>
      </p>
      {row.change && <ChangeLine change={row.change} fmt={fmt} isLabelHidden />}
      {!row.change && comparisonNote && <p className="text-sm text-muted">{comparisonNote}</p>}
    </div>
  );
}

/** What the rows whose names don't say it hold, said under the statement when they show. */
const ROW_NOTES: Partial<Record<ProfitAndLossRowId, string>> = {
  capital: 'money in or out that is neither Income nor Expense.',
  unclassified: 'money in or out with no Category yet, so not in Profit.',
  fxEffect: 'what moving FX rates did to balances outside CHF.',
  valuationEffect: 'what new values of Real Estate and Life policies did to Net worth.',
  otherBalanceChanges: 'opening balances, Balance snapshots and Accounts with no FX rate.',
};

const notesOf = (rows: readonly ProfitAndLossRow[]): { label: string; note: string }[] =>
  rows.flatMap(({ id, label }) => {
    const note = ROW_NOTES[id];
    return note ? [{ label, note }] : [];
  });

interface ProfitAndLossSectionProps {
  profitAndLoss: Promise<Pinnable<AnalyticsProfitAndLoss>>;
  fmt: Formatter;
}

/**
 * Analytics' Profit and loss, once it arrives (GLOSSARY: Profit and loss): the page's spine, its
 * Profit over the Period's statement, ruled as a ledger with no tile around
 * it, a row per figure from Income down to Net cash flow, then the FX effect, the Valuation effect
 * and Other balance changes when shown and the change in Net worth, double-ruled at its foot, each
 * with its sparkline across the Period's intervals from `sm` up. Expense reads positive; each
 * amount opens the Transactions behind it, for the
 * Valuation effect its Real Estate, the Pension page or, when both have a value, the Accounts (each
 * part under it opening its own page), or for the FX effect, Other balance changes and the change in
 * Net worth the Accounts. Beside it, when the
 * Account data reaches back that far, each row's amount over the Comparison period and its %
 * change, under one header naming the Comparison period's dates. Under it, a line for each shown row
 * whose name does not say what it holds. Its header holds its Card Period (GLOSSARY): pinned,
 * the statement reads over its own preset and compares with that preset's Comparison period.
 */
export async function ProfitAndLossSection({ profitAndLoss, fmt }: ProfitAndLossSectionProps) {
  const { rows, comparisonNote, toClassify, toClassifyInAll, reading, isPinned } =
    await profitAndLoss;
  const hasComparison = rows.some((row) => row.change !== null);
  const dates = { from: reading.from, to: reading.to };
  const periodWords = periodDates(dates, fmt.date);
  const comparisonWords = `vs ${periodDates(comparisonPeriod(reading.period, dates), fmt.date)}`;
  const headline = rows.find((row) => row.id === 'profit');
  const notes = notesOf(rows);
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
      {headline && <StatementHeadline row={headline} fmt={fmt} comparisonNote={comparisonNote} />}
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
                {/* Over both comparison columns from `sm` up; over the change alone on a phone. */}
                <th
                  scope="colgroup"
                  colSpan={2}
                  className={`${EARLIER_COLUMN_CLASS} pb-1.5 pl-6 text-right font-normal sm:whitespace-nowrap`}
                >
                  {comparisonWords}
                </th>
                <th scope="col" className="pb-1.5 pl-6 text-right font-normal sm:hidden">
                  {comparisonWords}
                </th>
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((row) => (
              <StatementRow
                key={row.id}
                row={row}
                fmt={fmt}
                hasComparison={hasComparison}
                toClassify={toClassify}
                toClassifyInAll={toClassifyInAll}
              />
            ))}
          </tbody>
        </table>
      </div>
      {notes.length > 0 && (
        <dl className="flex max-w-prose flex-col gap-1 pt-3 text-sm text-muted">
          {notes.map(({ label, note }) => (
            <div key={label}>
              <dt className="inline text-ink-soft">{label}</dt>: <dd className="inline">{note}</dd>
            </div>
          ))}
        </dl>
      )}
    </SectionCard>
  );
}
