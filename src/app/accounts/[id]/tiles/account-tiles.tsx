import { FigureChange } from '@/components/signed-change';
import type { ReactNode } from 'react';
import { HEADLINE_AMOUNT_CLASS, STATEMENT_HEADLINE_CLASS } from '@/components/surface';
import type { AccountTile, LedgerList } from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import type { Ledger, LedgerStatementBalanceRow } from '@/server/services/accounts/ledger';
import type { LedgerSpendingLine } from '@/server/services/accounts/ledger-spending';
import type { SnapshotCheck } from '@/server/services/balance-snapshots';
import { ChfLine } from '../ledger-chf';
import { showsMoneyInOut } from '../ledger-display';
import { balanceLine, dailyBalances } from './balance-line';
import { BalanceChart, MoneyChart } from './charts';
import { LatestRows } from './latest-rows';
import { MonthsTable } from './months-table';
import { RollingAmount } from './rolling-amount';
import { SpendingDetail, SpendingRanking } from './spending';
import { categoryTotals, payeeTotals, type SpendingTotal } from './spending-totals';
import { StatementBalancesGlance, StatementBalancesTable } from './statement-balances';
import { TileGrid, type Tile } from './tile-grid';

/** How many Categories or Payees a tile ranks; its detail has them all. */
const GLANCE_TOTALS = 6;

const TITLES: Record<AccountTile, string> = {
  balance: 'Balance',
  money: 'Money in and out',
  categories: 'Spending by Category',
  payees: 'Spending by Payee',
  'statement-balances': 'Statement balances',
  ledger: 'Ledger',
};

type TileContent = Omit<Tile, 'title' | 'control'>;

interface AccountTilesProps {
  ledger: Ledger;
  spending: readonly LedgerSpendingLine[];
  /** Every Balance snapshot of the Account, each checked, in or out of the Period. */
  snapshots: readonly SnapshotCheck[];
  /** The mismatch notice, for the Statement balances' detail. */
  mismatchNotice: ReactNode;
  /** The whole Ledger, for its own tile's detail. */
  ledgerDetail: ReactNode;
  /** The Period control for a tile's detail, keeping that tile open. */
  controlOf: (tile: AccountTile) => ReactNode;
  fmt: Formatter;
}

/**
 * The Account at a glance over the Ledger's Period, one tile a question (ADR-0050). An Account
 * with Balance snapshots alone has no money in or out: it has its balance and its Ledger.
 */
export function AccountTiles(props: AccountTilesProps) {
  const { ledger, ledgerDetail, controlOf, fmt } = props;
  const hasMoney = showsMoneyInOut(ledger.mode);
  const contents: TileContent[] = [
    balanceTile(
      ledger,
      fmt,
      hasMoney ? 'md:col-span-6 xl:col-span-7' : 'md:col-span-6 xl:col-span-12',
    ),
    ...(hasMoney ? [moneyTile(ledger, fmt), ...spendingTiles(props), statementTile(props)] : []),
    {
      id: 'ledger',
      span: 'md:col-span-6 xl:col-span-12 xl:row-span-2',
      glance: <LatestRows ledger={ledger} fmt={fmt} />,
      detail: ledgerDetail,
    },
  ];
  return (
    <TileGrid
      tiles={contents.map((content) => ({
        ...content,
        title: TITLES[content.id],
        control: controlOf(content.id),
      }))}
    />
  );
}

/** A change says its direction (ADR-0044): "CHF +250.00". */
function signedAmount(minor: number, currency: string, fmt: Formatter): string {
  const bare = fmt.amount(minor, { currency, hasCurrencyCode: false });
  return `${currency} ${minor > 0 ? '+' : ''}${bare}`;
}

function balanceTile(ledger: Ledger, fmt: Formatter, columns: string): TileContent {
  const { currency } = ledger.account;
  const { opening, closing, chf } = ledger;
  const drawn = balanceLine(dailyBalances(ledger));
  const change = closing.balanceMinor - opening.balanceMinor;
  const amount = (minor: number) => fmt.amount(minor, { currency, hasCurrencyCode: false });
  return {
    id: 'balance',
    span: `${columns} xl:row-span-2`,
    glance: (
      <>
        <p className={HEADLINE_AMOUNT_CLASS}>
          <RollingAmount text={fmt.amount(closing.balanceMinor, { currency })} />
        </p>
        {chf && <ChfLine chf={chf.closing} fmt={fmt} />}
        <p className="mt-1 text-sm text-muted tabular-nums">
          <FigureChange
            minor={change}
            earlierMinor={opening.balanceMinor}
            currency={currency}
            fmt={fmt}
          />{' '}
          since {fmt.date(opening.date)}
        </p>
        <BalanceChart {...drawn} className="mt-3 h-32 w-full flex-1" />
      </>
    ),
    detail: (
      <div className="flex flex-col gap-4">
        <BalanceChart {...drawn} className="h-40 w-full sm:h-64" />
        <MonthsTable
          label="Balance per month"
          months={ledger.months}
          columns={[
            {
              label: `Closing balance (${currency})`,
              cell: (month) => amount(month.closing.balanceMinor),
            },
          ]}
          fmt={fmt}
        />
      </div>
    ),
  };
}

function moneyTile(ledger: Ledger, fmt: Formatter): TileContent {
  const { currency } = ledger.account;
  const { moneyInMinor, moneyOutMinor } = ledger;
  const amount = (minor: number) => fmt.amount(minor, { currency, hasCurrencyCode: false });
  const months = ledger.months.map((month) => ({
    key: month.key,
    label: fmt.period(month.key),
    moneyIn: month.moneyInMinor,
    moneyOut: -month.moneyOutMinor,
  }));
  return {
    id: 'money',
    span: 'md:col-span-6 xl:col-span-5 xl:row-span-2',
    glance: (
      <>
        <p className={STATEMENT_HEADLINE_CLASS}>
          <RollingAmount text={signedAmount(moneyInMinor + moneyOutMinor, currency, fmt)} />
        </p>
        <p className="mt-1 text-sm text-muted tabular-nums">
          In {amount(moneyInMinor)} · Out {amount(-moneyOutMinor || 0)}
        </p>
        <MoneyChart months={months} className="mt-4 min-h-28 flex-1" />
      </>
    ),
    detail: (
      <div className="flex flex-col gap-4">
        <MoneyChart months={months} className="h-40 sm:h-56" />
        <MonthsTable
          label="Money in and out per month"
          months={ledger.months}
          columns={[
            {
              label: 'Money in',
              cell: ({ moneyInMinor: minor }) => (
                <span className={minor > 0 ? 'text-positive' : 'text-muted'}>{amount(minor)}</span>
              ),
            },
            { label: 'Money out', cell: (month) => amount(-month.moneyOutMinor || 0) },
            {
              label: `Net (${currency})`,
              cell: (month) => amount(month.moneyInMinor + month.moneyOutMinor),
            },
          ]}
          fmt={fmt}
        />
      </div>
    ),
  };
}

function spendingTiles({ ledger, spending }: AccountTilesProps): TileContent[] {
  const { currency } = ledger.account;
  const list: LedgerList = { accountId: ledger.account.id, preset: ledger.preset };
  const tileOf = (id: AccountTile, totals: readonly SpendingTotal[]): TileContent => ({
    id,
    span: 'md:col-span-3 xl:col-span-4 xl:row-span-2',
    // The lines stay with the detail: the tile needs only names and totals.
    glance: (
      <SpendingRanking
        totals={totals.slice(0, GLANCE_TOTALS).map((total) => ({ ...total, lines: [] }))}
        currency={currency}
      />
    ),
    detail: <SpendingDetail totals={totals} currency={currency} list={list} tile={id} />,
  });
  return [tileOf('categories', categoryTotals(spending)), tileOf('payees', payeeTotals(spending))];
}

function statementTile({ ledger, snapshots, mismatchNotice, fmt }: AccountTilesProps): TileContent {
  const { currency } = ledger.account;
  const { from, to } = ledger.period;
  const checks = ledger.rows
    .filter((row): row is LedgerStatementBalanceRow => row.kind === 'statementBalance')
    .toReversed();
  const mismatchesElsewhere = snapshots.filter(
    ({ isMismatch, date }) => isMismatch && (date < from || date > to),
  ).length;
  return {
    id: 'statement-balances',
    span: 'md:col-span-6 xl:col-span-4 xl:row-span-2',
    isWarning: mismatchesElsewhere > 0 || checks.some((check) => check.isMismatch),
    glance: (
      <StatementBalancesGlance
        checks={checks}
        mismatchesElsewhere={mismatchesElsewhere}
        currency={currency}
        fmt={fmt}
      />
    ),
    detail: (
      <div className="flex flex-col gap-4">
        {mismatchNotice}
        <StatementBalancesTable checks={checks} currency={currency} fmt={fmt} />
      </div>
    ),
  };
}
