import Link from 'next/link';
import { BADGE_CLASS, CARD_CLASS, GROUP_LABEL_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { loanToValueTone, type LoanToValueTone } from '@/lib/mortgages/loan-to-value';
import { wholeChf } from '@/lib/real-estate/format';
import { realEstatePath } from '@/lib/real-estate/links';
import type {
  MortgageOverview,
  MortgagesOverview,
  RealEstateOverview,
} from '@/server/services/mortgages';
import { mortgagePath, timeLeftLabel } from './view';
import { NAV_FORWARD } from '@/components/nav-transition';

/** Amber past first-rank lending, coral past the usual maximum: attention, never decoration. */
export const LOAN_TO_VALUE_TONE_CLASS: Record<LoanToValueTone, string> = {
  missing: '',
  within: '',
  'above-first-rank': 'text-warning',
  'above-maximum': 'text-negative',
};

const COLUMNS = [
  'Value',
  'Outstanding balance',
  'Net debt',
  'Equity',
  'Loan-to-value',
  'Next Maturity date',
] as const;

const HEAD_CLASS = `${GROUP_LABEL_CLASS} px-3 py-2 whitespace-nowrap`;
const CELL_CLASS = 'px-3 py-2 text-right tabular-nums whitespace-nowrap';
const NAME_CLASS = 'px-3 py-2 text-left font-normal whitespace-nowrap';

const MISSING = <span className="text-muted">—</span>;

/** Whole CHF; a debt reads positive, since every amount owed in the table is one. */
function Chf({
  minor,
  fmt,
  isOwed = false,
}: {
  minor: number | null;
  fmt: Formatter;
  isOwed?: boolean;
}) {
  if (minor === null) return MISSING;
  // 0 - owed, not -owed: nothing owed reads as 0, never -0.
  return <>{wholeChf(isOwed ? 0 - minor : minor, fmt)}</>;
}

function LoanToValue({ share, fmt }: { share: number | null; fmt: Formatter }) {
  return share === null ? MISSING : <>{fmt.percent(share)}</>;
}

interface RowProps<T> {
  item: T;
  date: string;
  fmt: Formatter;
}

/** A Real Estate's own row, heading the Mortgages secured on it. */
function RealEstateRow({ item, fmt }: RowProps<RealEstateOverview>) {
  const owedMinor = item.equityMinor === null ? null : item.equityMinor - item.valueMinor;
  return (
    <tr className="bg-sunken/50">
      <th scope="rowgroup" className={`${NAME_CLASS} font-medium`}>
        <Link
          transitionTypes={NAV_FORWARD}
          href={realEstatePath(item.id)}
          className="hover:underline"
        >
          {item.name}
        </Link>
        {item.isSold && <span className={`${BADGE_CLASS.neutral} ml-2`}>Sold</span>}
      </th>
      <td className={`${CELL_CLASS} font-medium ${item.isSold ? 'text-muted' : ''}`}>
        <Chf minor={item.valueMinor} fmt={fmt} />
      </td>
      <td className={CELL_CLASS}>
        <Chf minor={owedMinor} fmt={fmt} isOwed />
      </td>
      <td className={CELL_CLASS} />
      <td className={`${CELL_CLASS} font-medium`}>
        <Chf minor={item.equityMinor} fmt={fmt} />
      </td>
      <td
        className={`${CELL_CLASS} font-medium ${LOAN_TO_VALUE_TONE_CLASS[loanToValueTone(item.loanToValue)]}`}
      >
        <LoanToValue share={item.loanToValue} fmt={fmt} />
      </td>
      <td className={CELL_CLASS} />
    </tr>
  );
}

/** A Mortgage's row, set in under its Real Estate. */
function MortgageRow({ item, date, fmt }: RowProps<MortgageOverview>) {
  const { nextMaturity, openTranches } = item;
  return (
    <tr className="hover:bg-sunken">
      <th scope="row" className={`${NAME_CLASS} pl-8`}>
        <Link
          transitionTypes={NAV_FORWARD}
          href={mortgagePath(item.id)}
          className="hover:underline"
        >
          {item.name}
        </Link>
        <span className="ml-2 text-xs text-muted">
          {openTranches} open Tranche{openTranches === 1 ? '' : 's'}
        </span>
      </th>
      <td className={CELL_CLASS} />
      <td className={CELL_CLASS}>
        <Chf minor={item.outstandingBalanceMinor} fmt={fmt} isOwed />
      </td>
      <td className={CELL_CLASS}>
        <Chf minor={item.netDebtMinor} fmt={fmt} isOwed />
      </td>
      <td className={CELL_CLASS} />
      <td className={CELL_CLASS} />
      <td className={CELL_CLASS}>
        {nextMaturity === null ? (
          MISSING
        ) : (
          <span title={nextMaturity.trancheName}>
            {fmt.date(nextMaturity.maturityDate)}
            <span className="ml-2 text-xs text-muted">{timeLeftLabel(nextMaturity, date)}</span>
          </span>
        )}
      </td>
    </tr>
  );
}

interface GroupProps {
  /** Null for the Mortgages naming no Real Estate. */
  realEstate: RealEstateOverview | null;
  mortgages: readonly MortgageOverview[];
  date: string;
  fmt: Formatter;
}

function Group({ realEstate, mortgages, date, fmt }: GroupProps) {
  return (
    <tbody className="border-b border-rule last:border-b-0">
      {realEstate ? (
        <RealEstateRow item={realEstate} date={date} fmt={fmt} />
      ) : (
        <tr className="bg-sunken/50">
          <th scope="rowgroup" colSpan={COLUMNS.length + 1} className={`${NAME_CLASS} text-muted`}>
            Not secured on any Real Estate
          </th>
        </tr>
      )}
      {mortgages.length === 0 && (
        <tr>
          <td colSpan={COLUMNS.length + 1} className="px-3 py-2 pl-8 text-sm text-muted">
            No Mortgage secured on it.
          </td>
        </tr>
      )}
      {mortgages.map((mortgage) => (
        <MortgageRow key={mortgage.id} item={mortgage} date={date} fmt={fmt} />
      ))}
    </tbody>
  );
}

interface MortgagesLedgerProps {
  overview: MortgagesOverview;
  fmt: Formatter;
}

/**
 * Every Real Estate as a group of rows: its value, Outstanding balance, Equity and
 * Loan-to-value, then the Mortgages secured on it with their Outstanding balance, Net debt and
 * next Maturity date. Mortgages naming no Real Estate close the table.
 */
export function MortgagesLedger({ overview, fmt }: MortgagesLedgerProps) {
  const { date, realEstate, unsecured } = overview;
  return (
    <div className={`${CARD_CLASS} overflow-x-auto`}>
      <table aria-label="Real Estate and Mortgages" className="w-full min-w-[52rem] text-sm">
        <thead className="border-b border-rule">
          <tr>
            <th scope="col" className={`${HEAD_CLASS} text-left`}>
              Real Estate / Mortgage
            </th>
            {COLUMNS.map((column) => (
              <th key={column} scope="col" className={`${HEAD_CLASS} text-right`}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        {realEstate.map((item) => (
          <Group key={item.id} realEstate={item} mortgages={item.mortgages} date={date} fmt={fmt} />
        ))}
        {unsecured.length > 0 && (
          <Group realEstate={null} mortgages={unsecured} date={date} fmt={fmt} />
        )}
      </table>
    </div>
  );
}
