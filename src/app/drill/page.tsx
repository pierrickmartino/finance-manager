import { Icon } from '@/components/app-shell/icon';
import { BackLink } from '@/components/links';
import { PageHeader } from '@/components/page-header';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Metadata } from 'next';
import Link from 'next/link';
import { FieldError } from '@/components/form';
import { drillUrl, unconvertedUrl, type DrillTarget } from '@/lib/reporting/drill-link';
import { backLink, originFromParams } from '@/lib/reporting/drill-origin';
import {
  changeWorking,
  drillFilterLine,
  drillHeadline,
  leftOutForFx,
} from '@/lib/reporting/drill-summary';
import { cellFromParams, queryFromParams, type UrlParams } from '@/lib/reporting/report-params';
import { getServiceContext } from '@/server/app-context';
import type { Formatter } from '@/lib/format';
import { getFormatter } from '@/server/formatter';
import { readOnce, titled } from '@/server/page-metadata';
import { ServiceError } from '@/server/services/errors';
import {
  ends,
  isExcept,
  isThrough,
  isTimeAxis,
  keptBy,
  listCellTransactions,
  type AxisSelector,
  type CellRef,
  type ReportAxis,
  type CellTransaction,
  type CellTransactionPage,
  type ReportHeader,
  type ReportTable,
  type ReportQueryInput,
} from '@/server/services/reporting';
import { loadFilterLists, loadReport, type FilterLists } from './load';
import { DrillTable, type DrillTableColumn } from './drill-table';
import { WARNING_NOTICE_CLASS, TEXT_LINK_CLASS, GHOST_BUTTON_CLASS } from '@/components/surface';

type Chf = (minor: number) => string;

async function loadCell(
  query: ReportQueryInput,
  cell: CellRef,
): Promise<{ page: CellTransactionPage | null; error: string | null }> {
  try {
    return {
      page: await listCellTransactions(await getServiceContext(), query, cell),
      error: null,
    };
  } catch (error: unknown) {
    if (error instanceof ServiceError) return { page: null, error: error.message };
    throw error;
  }
}

/** At most this many names in "All but …"; past it, "Other", as the chart calls it. */
const EXCEPT_NAMES = 2;

const headerLabel = (headers: ReportHeader[] | undefined, key: string | null): string =>
  headers?.find((header) => header.key === key)?.label ?? key ?? 'None';

/**
 * One axis of the cell in words: its key's label; for every key but some, or every key up to
 * one, the periods kept on a time axis ("Jan 2025 to Feb 2025"), else "All but Rent" or "Other".
 */
function describeSelector(
  headers: ReportHeader[] | undefined,
  axis: ReportAxis | null | undefined,
  selector: AxisSelector | undefined,
): string | null {
  if (selector === undefined) return null;
  if (!isExcept(selector) && !isThrough(selector)) return headerLabel(headers, selector);
  const kept = ends(keptBy(headers ?? [], (header) => header.key, selector));
  if (isTimeAxis(axis ?? null) && kept) {
    const [first, last] = kept;
    return first === last ? first.label : `${first.label} to ${last.label}`;
  }
  if (isThrough(selector)) return `Up to ${headerLabel(headers, selector.through)}`;
  if (selector.except.length === 0) return 'All';
  if (selector.except.length > EXCEPT_NAMES) return 'Other';
  return `All but ${selector.except.map((key) => headerLabel(headers, key)).join(', ')}`;
}

/** "Mar 2025 · Food › Groceries": the labels of the cell's row and column. */
function describeCell(report: ReportTable | null, cell: CellRef): string {
  const parts = [
    describeSelector(report?.rows, report?.query.rows, cell.row),
    describeSelector(report?.columns, report?.query.columns, cell.column),
  ].filter((part): part is string => part !== null);
  return parts.length ? parts.join(' · ') : 'All';
}

/** The change a cell's subtotals work out, each period by its label. */
function changeLine(
  page: CellTransactionPage,
  report: ReportTable | null,
  chf: Chf,
): string | null {
  if (!page.subtotals) return null;
  const labelled = page.subtotals.map((period) => ({
    label: headerLabel(report?.rows, period.key),
    sumChfMinor: period.sumChfMinor,
  }));
  return changeWorking(labelled, chf);
}

/** The report a Drill-down's URL asks for, and what is behind the cell it names. */
const loadDrill = readOnce(async (params: UrlParams) => {
  const query = queryFromParams(params);
  const cell = cellFromParams(params);
  const [{ report }, { page, error }] = await Promise.all([
    loadReport(query),
    loadCell(query, cell),
  ]);
  return { report, cell, page, error, title: `Transactions in ${describeCell(report, cell)}` };
});

interface DrillPageProps {
  searchParams: Promise<UrlParams>;
}

export async function generateMetadata({ searchParams }: DrillPageProps): Promise<Metadata> {
  return titled((await loadDrill(await searchParams)).title);
}

/**
 * A Drill-down (GLOSSARY): the Transactions behind one reported number, with the number worked
 * out from them, the filters it was counted under, and the way back to where it was opened.
 */
export default async function DrillPage({ searchParams }: DrillPageProps) {
  const params = await searchParams;
  const origin = originFromParams(params);
  const fmt = await getFormatter();
  const [{ report, cell, page, error, title }, lists] = await Promise.all([
    loadDrill(params),
    loadFilterLists(),
  ]);

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title={title}
        back={<BackLink {...backLink(origin)} />}
        context={report && <FilterLine report={report} lists={lists} fmt={fmt} />}
      />
      {error && <FieldError message={error} />}
      {page && (
        <DrillBody
          page={page}
          report={report}
          drill={report && { query: report.query, origin }}
          cell={cell}
          fmt={fmt}
        />
      )}
    </section>
  );
}

interface FilterLineProps {
  report: ReportTable;
  lists: FilterLists;
  fmt: Formatter;
}

/** The period and the filters the number was counted under. */
function FilterLine({ report, lists, fmt }: FilterLineProps) {
  const { from, to } = report.range;
  const period = from <= to ? `${fmt.date(from)} – ${fmt.date(to)}` : 'No complete period yet';
  return (
    <p aria-label="Filters">{drillFilterLine(report.query, lists, period, fmt.date).join(' · ')}</p>
  );
}

interface DrillBodyProps {
  page: CellTransactionPage;
  report: ReportTable | null;
  /** Where the other pages of the Drill-down lead; null without a report. */
  drill: DrillTarget | null;
  cell: CellRef;
  fmt: Formatter;
}

/** The number worked out, what it leaves out, and its Transactions, page by page. */
function DrillBody({ page, report, drill, cell, fmt }: DrillBodyProps) {
  const chf: Chf = (minor) => fmt.amount(minor, { currency: BASE_CURRENCY });
  const change = changeLine(page, report, chf);
  return (
    <>
      <p role="status" className="text-lg text-ink tabular-nums">
        {change ?? drillHeadline(page, chf)}
      </p>
      {change && (
        <p className="-mt-4 text-sm text-muted tabular-nums">{drillHeadline(page, chf)}</p>
      )}
      {page.unconvertedCount > 0 && report && (
        <UnconvertedNotice
          count={page.unconvertedCount}
          href={unconvertedUrl(report.query, cell, page.span)}
        />
      )}
      <CellTable transactions={page.transactions} fmt={fmt} />
      {page.pageCount > 1 && drill && (
        <Pager page={page} hrefOf={(number) => drillUrl(drill, { ...cell, page: number })} />
      )}
    </>
  );
}

/** How many Transactions the number leaves out for want of an FX rate, and where to see them. */
function UnconvertedNotice({ count, href }: { count: number; href: string }) {
  return (
    <p role="status" className={WARNING_NOTICE_CLASS}>
      {leftOutForFx(count, 'Transaction')}{' '}
      <Link href={href} className={TEXT_LINK_CLASS}>
        See {count === 1 ? 'it' : 'them'} in Transactions
      </Link>
    </p>
  );
}

interface PagerProps {
  page: CellTransactionPage;
  hrefOf: (page: number) => string;
}

function Pager({ page, hrefOf }: PagerProps) {
  return (
    <nav aria-label="Pages" className="flex items-center gap-4 text-sm">
      {page.page > 1 && (
        <Link href={hrefOf(page.page - 1)} className={GHOST_BUTTON_CLASS}>
          <Icon name="collapse" />
          Previous
        </Link>
      )}
      <span>
        Page {page.page} of {page.pageCount}
      </span>
      {page.page < page.pageCount && (
        <Link href={hrefOf(page.page + 1)} className={GHOST_BUTTON_CLASS}>
          Next
          <Icon name="expand" />
        </Link>
      )}
    </nav>
  );
}

/** What a Transaction adds to the number, in CHF, with how many of a split one's lines count. */
function countedColumn(fmt: Formatter): DrillTableColumn<CellTransaction> {
  return {
    heading: 'Counted (CHF)',
    cell: (transaction) => (
      <>
        {fmt.amount(transaction.chfMinor, { currency: BASE_CURRENCY, hasPlus: true })}
        {transaction.countedLineCount !== null && (
          <span className="block text-xs text-muted">
            {transaction.countedLineCount} of {transaction.splitLines.length} lines
          </span>
        )}
      </>
    ),
  };
}

interface CellTableProps {
  transactions: CellTransaction[];
  fmt: Formatter;
}

/**
 * The listed Transactions. "Counted (CHF)" is what each one adds to the number: for a split
 * Transaction, only its lines in the cell, so it can differ from the native Amount.
 */
function CellTable({ transactions, fmt }: CellTableProps) {
  return <DrillTable transactions={transactions} fmt={fmt} extraColumn={countedColumn(fmt)} />;
}
