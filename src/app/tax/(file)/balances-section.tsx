import Link from 'next/link';
import type { ReactElement, ReactNode } from 'react';
import {
  DATA_CELL_CLASS,
  DATA_HEAD_CLASS,
  DATA_NAME_CLASS,
  DATA_NUMBER_CLASS,
  DATA_NUMBER_HEAD_CLASS,
  DATA_PHONE_LINE_CLASS,
  DATA_WIDE_CLASS,
  DataTable,
} from '@/components/data-table';
import { TotalAmount } from '@/components/total-amount';
import { CARD_CLASS, ROW_LINK_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { lifePolicyPath } from '@/lib/pension/links';
import { realEstateHref } from '@/lib/real-estate/links';
import { leftOutForFx } from '@/lib/reporting/drill-summary';
import { describeUsedRate } from '@/lib/tax/used-rate';
import type {
  TaxBalance,
  TaxFile,
  TaxLifePolicy,
  TaxRealEstate,
  TaxTotal,
} from '@/server/services/tax';
import { IN_CREDIT, isInCredit, owedTotal, statedMinor } from './stated';
import { PartialMark } from './total-link';

/**
 * What the household held and owed at the end of the Tax year, or today while it is running:
 * Accounts, loans as debts, Life policies not tied to 3a, and the names of its Real Estate.
 */
export function BalancesSection({ file, fmt }: { file: TaxFile; fmt: Formatter }): ReactElement {
  const day = file.isToDate ? `as of today, ${fmt.date(file.to)}` : `on ${fmt.date(file.to)}`;
  return (
    <>
      <Titled id="balances" title={`Balances ${day}`}>
        <BalanceTable
          label="Balances"
          empty="No Account was open by that day."
          rows={file.balances}
          total={file.heldTotals.balances}
          fmt={fmt}
        />
        <p className="max-w-3xl text-xs text-muted">
          3a Accounts, Life policies tied to 3a and Pension assets are left out.
        </p>
      </Titled>
      <Titled id="debts" title={`Debts ${day}`}>
        <BalanceTable
          label="Debts"
          empty="No loan Account was open by that day."
          rows={file.debts}
          total={owedTotal(file.heldTotals.debts)}
          fmt={fmt}
        />
      </Titled>
      <Titled id="life-policies" title={`Life policies not tied to 3a ${day}`}>
        <LifePolicyTable
          policies={file.lifePolicies}
          total={file.heldTotals.lifePolicies}
          fmt={fmt}
        />
      </Titled>
      <Titled id="real-estate" title={`Real Estate held ${day}`}>
        <RealEstateNames realEstate={file.realEstate} date={file.to} />
      </Titled>
    </>
  );
}

function Titled({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className={SECTION_TITLE_CLASS}>
        {title}
      </h2>
      {children}
    </section>
  );
}

interface BalanceTableProps {
  label: string;
  empty: string;
  rows: readonly TaxBalance[];
  total: TaxTotal;
  fmt: Formatter;
}

function BalanceTable({ label, empty, rows, total, fmt }: BalanceTableProps) {
  const chf = <TotalValue total={total} fmt={fmt} />;
  return (
    <DataTable
      label={label}
      empty={empty}
      head={
        <>
          <th className={DATA_HEAD_CLASS}>Account</th>
          <th className={`${DATA_NUMBER_HEAD_CLASS} ${DATA_WIDE_CLASS} whitespace-nowrap`}>
            Statement balance
          </th>
          <th className={DATA_NUMBER_HEAD_CLASS}>Balance</th>
          <th className={`${DATA_NUMBER_HEAD_CLASS} ${DATA_WIDE_CLASS}`}>In {BASE_CURRENCY}</th>
        </>
      }
      foot={
        <>
          <TotalHead total={total} />
          <td className={DATA_WIDE_CLASS} />
          <td className={DATA_NUMBER_CLASS}>
            <span className="sm:hidden">{chf}</span>
          </td>
          <td className={`${DATA_NUMBER_CLASS} ${DATA_WIDE_CLASS}`}>{chf}</td>
        </>
      }
    >
      {rows.map((row) => (
        <BalanceRow key={row.accountId} row={row} fmt={fmt} />
      ))}
    </DataTable>
  );
}

function TotalHead({ total }: { total: TaxTotal }) {
  return (
    <th scope="row" className={`${DATA_NAME_CLASS} font-medium`}>
      Total
      {total.unconvertedCount > 0 && (
        <p className="text-xs font-normal text-warning">
          {leftOutForFx(total.unconvertedCount, 'Account')}
        </p>
      )}
    </th>
  );
}

function TotalValue({ total, fmt }: { total: TaxTotal; fmt: Formatter }) {
  return (
    <>
      <TotalAmount minor={total.chfMinor} fmt={fmt} />
      <PartialMark total={total} />
    </>
  );
}

function BalanceRow({ row, fmt }: { row: TaxBalance; fmt: Formatter }) {
  const { accountId, name, bankName, currency, balanceMinor, snapshotDate, statement } = row;
  const stated = (minor: number) => fmt.amount(statedMinor(row, minor), { currency });
  const chf = <ChfValue row={row} fmt={fmt} />;
  return (
    <tr>
      <td className={DATA_NAME_CLASS}>
        <Link
          href={accountHref(accountId)}
          title={name}
          className={`block truncate pointer-coarse:py-3 ${ROW_LINK_CLASS}`}
        >
          {name}
        </Link>
        <p className="truncate text-xs text-muted">{bankName}</p>
        {snapshotDate && (
          <p className="text-xs text-muted">Balance snapshot of {fmt.date(snapshotDate)}</p>
        )}
        {isInCredit(row) && <p className="text-xs text-muted">{IN_CREDIT}</p>}
        {statement && (
          <div className={DATA_PHONE_LINE_CLASS}>
            Statement balance {stated(statement.balanceMinor)}
            <Difference row={row} fmt={fmt} />
          </div>
        )}
      </td>
      <td className={`${DATA_NUMBER_CLASS} ${DATA_WIDE_CLASS}`}>
        {statement ? stated(statement.balanceMinor) : '—'}
        <Difference row={row} fmt={fmt} />
      </td>
      <td className={DATA_NUMBER_CLASS}>
        {stated(balanceMinor)}
        {currency !== BASE_CURRENCY && <p className={DATA_PHONE_LINE_CLASS}>{chf}</p>}
      </td>
      <td className={`${DATA_NUMBER_CLASS} ${DATA_WIDE_CLASS}`}>{chf}</td>
    </tr>
  );
}

function ChfValue({ row, fmt }: { row: TaxBalance; fmt: Formatter }) {
  if (row.chfMinor === null) return <span className="text-warning">No FX rate</span>;
  const rate = row.rate && describeUsedRate(row.rate, fmt);
  return (
    <>
      {fmt.amount(statedMinor(row, row.chfMinor), { currency: BASE_CURRENCY })}
      {rate && <span className="block text-xs text-muted">{rate}</span>}
    </>
  );
}

/** By how much the balance is above or below the Statement balance; nothing when they agree. */
function Difference({ row, fmt }: { row: TaxBalance; fmt: Formatter }) {
  const difference = row.statement?.differenceMinor ?? 0;
  if (difference === 0) return null;
  const amount = fmt.amount(Math.abs(difference), { currency: row.currency });
  // A loan's balance is stated as what it owes, which goes the other way
  const words =
    row.kind === 'loan'
      ? `${amount} ${difference > 0 ? 'less' : 'more'} owed`
      : `Balance is ${amount} ${difference > 0 ? 'higher' : 'lower'}`;
  return <p className="text-xs text-warning">{words}</p>;
}

interface LifePolicyTableProps {
  policies: readonly TaxLifePolicy[];
  total: TaxTotal;
  fmt: Formatter;
}

function LifePolicyTable({ policies, total, fmt }: LifePolicyTableProps) {
  return (
    <DataTable
      label="Life policies not tied to 3a"
      empty="No Life policy outside 3a had a value on that day."
      head={
        <>
          <th className={DATA_HEAD_CLASS}>Life policy</th>
          <th className={`${DATA_HEAD_CLASS} ${DATA_WIDE_CLASS}`}>Holder</th>
          <th className={DATA_NUMBER_HEAD_CLASS}>Surrender value</th>
        </>
      }
      foot={
        policies.length > 1 && (
          <>
            <TotalHead total={total} />
            <td className={DATA_WIDE_CLASS} />
            <td className={DATA_NUMBER_CLASS}>
              <TotalValue total={total} fmt={fmt} />
            </td>
          </>
        )
      }
    >
      {policies.map((policy) => (
        <LifePolicyRow key={policy.id} policy={policy} fmt={fmt} />
      ))}
    </DataTable>
  );
}

function LifePolicyRow({ policy, fmt }: { policy: TaxLifePolicy; fmt: Formatter }) {
  const { id, name, holderName, valueMinor, valueDate } = policy;
  return (
    <tr>
      <td className={DATA_NAME_CLASS}>
        <Link
          href={lifePolicyPath(id)}
          title={name}
          className={`block truncate pointer-coarse:py-3 ${ROW_LINK_CLASS}`}
        >
          {name}
        </Link>
        <p className={`truncate ${DATA_PHONE_LINE_CLASS}`}>{holderName}</p>
      </td>
      <td className={`${DATA_CELL_CLASS} ${DATA_WIDE_CLASS} whitespace-nowrap text-muted`}>
        {holderName}
      </td>
      <td className={DATA_NUMBER_CLASS}>
        {fmt.amount(valueMinor, { currency: BASE_CURRENCY })}
        <p className="text-xs text-muted">Value of {fmt.date(valueDate)}</p>
      </td>
    </tr>
  );
}

function RealEstateNames({
  realEstate,
  date,
}: {
  realEstate: readonly TaxRealEstate[];
  date: string;
}) {
  if (realEstate.length === 0) {
    return <p className="text-sm text-muted">No Real Estate had a value on that day.</p>;
  }
  return (
    <>
      <ul className={`${CARD_CLASS} divide-y divide-rule`}>
        {realEstate.map(({ id, name }) => (
          <li key={id} className="px-3 py-2 text-sm">
            <Link
              href={realEstateHref(id, date)}
              className={`block break-words pointer-coarse:py-3 ${ROW_LINK_CLASS}`}
            >
              {name}
            </Link>
          </li>
        ))}
      </ul>
      <p className="max-w-3xl text-xs text-muted">
        Named without an amount: your own Valuation is not a tax value.
      </p>
    </>
  );
}
