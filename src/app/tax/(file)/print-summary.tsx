import { Children, type ReactElement, type ReactNode } from 'react';
import { PAGE_TITLE_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { TotalAmount } from '@/components/total-amount';
import { periodDates } from '@/lib/analytics/period';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { leftOutForFx } from '@/lib/reporting/drill-summary';
import { TAX_FX_RATE_NAMES, type TaxFxRateKind } from '@/lib/tax/fx-rates';
import { NO_HOLDER_ID, NO_HOLDER_NAME } from '@/lib/tax/links';
import { describeTaxProblem } from '@/lib/tax/problems';
import { describeUsedRate } from '@/lib/tax/used-rate';
import type { TaxBalance, TaxFile, TaxTotal } from '@/server/services/tax';
import { IN_CREDIT, isInCredit, owedTotal, statedMinor } from './stated';
import { PartialMark } from './total-link';

interface PrintSummaryProps {
  file: TaxFile;
  fmt: Formatter;
}

/**
 * What the Tax file prints: its totals, balances and problems on white paper, with no Transaction
 * and nothing to press. On screen it is not there; in print it is all there is (`data-print-view`,
 * globals.css), so what is unfolded or open on the page changes nothing.
 */
export function PrintSummary({ file, fmt }: PrintSummaryProps): ReactElement {
  const day = file.isToDate ? `as of ${fmt.date(file.to)}` : `on ${fmt.date(file.to)}`;
  return (
    <section
      aria-labelledby="print-title"
      data-print-view
      className="hidden text-sm text-ink print:block"
    >
      <h2 id="print-title" className={PAGE_TITLE_CLASS}>
        Tax file {file.year}
      </h2>
      <p>
        {periodDates(file, fmt.date)}
        {file.isToDate && ', the year to date'}. Totals are in {BASE_CURRENCY}, a cost negative.
      </p>
      <PrintList id="problems" title="What is incomplete" empty="Nothing is incomplete.">
        {file.problems.map((problem, index) => (
          <PrintRow key={index} name={describeTaxProblem(problem, fmt).text} />
        ))}
      </PrintList>
      <FlowLists file={file} fmt={fmt} />
      <HeldLists file={file} day={day} fmt={fmt} />
      <RatesList file={file} fmt={fmt} />
    </section>
  );
}

/** What moved in the year: Tax groups, Mortgage interest and 3a contributions. */
function FlowLists({ file, fmt }: PrintSummaryProps) {
  return (
    <>
      <PrintList id="tax-groups" title="Tax groups" empty="No Tax groups.">
        {file.taxGroups.map(({ id, name, mortgageInterestLeftOut, ...total }) => (
          <PrintRow key={id} name={name} value={<PrintTotal total={total} fmt={fmt} />}>
            <LeftOut total={total} noun="amount" />
            {mortgageInterestLeftOut && (
              <p>
                Leaves out <PrintTotal total={mortgageInterestLeftOut} fmt={fmt} /> of Mortgage
                interest.
              </p>
            )}
          </PrintRow>
        ))}
      </PrintList>
      <PrintList id="mortgage-interest" title="Mortgage interest" empty="No Mortgage interest.">
        {file.mortgageInterest.map(({ id, name, ...total }) => (
          <PrintRow key={id} name={name} value={<PrintTotal total={total} fmt={fmt} />}>
            <LeftOut total={total} noun="amount" />
          </PrintRow>
        ))}
      </PrintList>
      <PrintList id="contributions" title="3a contributions" empty="No 3a Account.">
        {file.contributions.byHolder.map(({ holder, accounts, ...total }) => (
          <PrintRow
            key={holder?.id ?? NO_HOLDER_ID}
            name={holder?.name ?? NO_HOLDER_NAME}
            value={<PrintTotal total={total} fmt={fmt} />}
          >
            <LeftOut total={total} noun="amount" />
            {accounts.map((account) => (
              <p key={account.id}>
                {account.name}, {account.bankName}: <PrintTotal total={account} fmt={fmt} />
              </p>
            ))}
          </PrintRow>
        ))}
      </PrintList>
    </>
  );
}

/** What was held and owed on the last day read, each list with its total. */
function HeldLists({ file, day, fmt }: PrintSummaryProps & { day: string }) {
  const { balances, debts, lifePolicies, realEstate, heldTotals } = file;
  return (
    <>
      <PrintList id="balances" title={`Balances ${day}`} empty="No Account.">
        {balances.map((row) => (
          <BalanceRow key={row.accountId} row={row} fmt={fmt} />
        ))}
        {balances.length > 0 && <TotalRow total={heldTotals.balances} fmt={fmt} />}
      </PrintList>
      <PrintList id="debts" title={`Debts ${day}`} empty="No loan Account.">
        {debts.map((row) => (
          <BalanceRow key={row.accountId} row={row} fmt={fmt} />
        ))}
        {debts.length > 0 && <TotalRow total={owedTotal(heldTotals.debts)} fmt={fmt} />}
      </PrintList>
      <PrintList
        id="life-policies"
        title={`Life policies not tied to 3a ${day}`}
        empty="No Life policy."
      >
        {lifePolicies.map(({ id, name, holderName, valueMinor, valueDate }) => (
          <PrintRow
            key={id}
            name={name}
            value={fmt.amount(valueMinor, { currency: BASE_CURRENCY })}
          >
            <p>
              {holderName}, value of {fmt.date(valueDate)}
            </p>
          </PrintRow>
        ))}
        {lifePolicies.length > 1 && <TotalRow total={heldTotals.lifePolicies} fmt={fmt} />}
      </PrintList>
      <PrintList id="real-estate" title={`Real Estate held ${day}`} empty="No Real Estate.">
        {realEstate.map(({ id, name }) => (
          <PrintRow key={id} name={name} />
        ))}
      </PrintList>
    </>
  );
}

/** The Tax FX rates of each foreign Currency, and what stands in for one not entered. */
function RatesList({ file: { rates, isToDate }, fmt }: PrintSummaryProps) {
  const worded = (kind: TaxFxRateKind, rate: string | null) =>
    `${TAX_FX_RATE_NAMES[kind]} ${rate === null ? 'not entered' : fmt.exactRate(rate)}`;
  return (
    <PrintList id="rates" title="Rates used" empty={`Every amount is in ${BASE_CURRENCY}.`}>
      {rates.currencies.map(({ currency, average, yearEnd }) => (
        <PrintRow key={currency} name={currency}>
          <p>
            {sentence(worded('average', average))},{' '}
            {isToDate ? 'balances at the FX rate of the day' : worded('yearEnd', yearEnd)}.
          </p>
          {(average === null || (!isToDate && yearEnd === null)) && (
            <p>Without a Tax FX rate, the FX rate of each amount’s own date is used.</p>
          )}
        </PrintRow>
      ))}
    </PrintList>
  );
}

const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

interface PrintListProps {
  id: string;
  title: string;
  /** Said in the list's place when it has no row. */
  empty: string;
  children: ReactNode;
}

function PrintList({ id, title, empty, children }: PrintListProps) {
  return (
    <section aria-labelledby={`print-${id}`} className="mt-5">
      <h3 id={`print-${id}`} className={`break-after-avoid ${SECTION_TITLE_CLASS}`}>
        {title}
      </h3>
      {Children.toArray(children).length === 0 ? (
        <p>{empty}</p>
      ) : (
        <ul className="mt-1 divide-y divide-rule border-y border-rule">{children}</ul>
      )}
    </section>
  );
}

/** One row, never cut across two pages: its name, its figure at the right, its notes under them. */
function PrintRow({
  name,
  value,
  children,
}: {
  name: string;
  value?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="break-inside-avoid py-1">
      <div className="flex items-baseline justify-between gap-x-4">
        <span className="min-w-0 break-words">{name}</span>
        {value && <span className="shrink-0 whitespace-nowrap tabular-nums">{value}</span>}
      </div>
      {children && <div className="text-xs text-muted tabular-nums">{children}</div>}
    </li>
  );
}

function BalanceRow({ row, fmt }: { row: TaxBalance; fmt: Formatter }) {
  const { name, bankName, currency, balanceMinor, snapshotDate, chfMinor } = row;
  const rate = row.rate && describeUsedRate(row.rate, fmt);
  const stated = (minor: number, code: string) =>
    fmt.amount(statedMinor(row, minor), { currency: code });
  const value = chfMinor === null ? 'No FX rate' : stated(chfMinor, BASE_CURRENCY);
  return (
    <PrintRow name={name} value={value}>
      <p>
        {bankName}
        {currency !== BASE_CURRENCY && `, ${stated(balanceMinor, currency)}`}
        {rate && ` ${rate}`}
        {snapshotDate && `, Balance snapshot of ${fmt.date(snapshotDate)}`}
        {isInCredit(row) && `. ${IN_CREDIT}`}
      </p>
    </PrintRow>
  );
}

function TotalRow({ total, fmt }: { total: TaxTotal; fmt: Formatter }) {
  return (
    <li className="break-inside-avoid break-before-avoid py-1 font-medium">
      <div className="flex items-baseline justify-between gap-x-4">
        <span>Total</span>
        <PrintTotal total={total} fmt={fmt} />
      </div>
      <LeftOut total={total} noun="Account" />
    </li>
  );
}

function PrintTotal({ total, fmt }: { total: TaxTotal; fmt: Formatter }) {
  return (
    <span className="whitespace-nowrap tabular-nums">
      <TotalAmount minor={total.chfMinor} fmt={fmt} />
      <PartialMark total={total} />
    </span>
  );
}

/** Says how many amounts a "(partial)" total leaves out. */
function LeftOut({ total, noun }: { total: TaxTotal; noun: 'amount' | 'Account' }) {
  if (total.unconvertedCount === 0) return null;
  return <p className="text-xs font-normal">{leftOutForFx(total.unconvertedCount, noun)}</p>;
}
