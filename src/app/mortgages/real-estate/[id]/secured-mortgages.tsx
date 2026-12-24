import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  SECTION_TITLE_CLASS,
  ROW_LINK_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { mortgagePath } from '@/lib/mortgages/links';
import { wholeChf } from '@/lib/real-estate/format';
import { BASE_CURRENCY } from '@/lib/currency';
import type { RealEstateSummary } from '@/server/services/mortgages';
import { HEAD_CELL, NUMBER_CELL, NUMBER_HEAD_CELL } from '@/components/table-cells';

/** Whole CHF, as every Real Estate amount is shown; a dash when unknown. */
function WholeChf({ minor, fmt }: { minor: number | null; fmt: Formatter }) {
  if (minor === null) return <span className="text-muted">—</span>;
  return <>{wholeChf(minor, fmt)}</>;
}

interface FigureProps {
  id: string;
  label: string;
  note: string | null;
  children: ReactNode;
}

function Figure({ id, label, note, children }: FigureProps) {
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-1">
      <span id={id} className={GROUP_LABEL_CLASS}>
        {label}
      </span>
      <span className={HEADLINE_AMOUNT_CLASS}>{children}</span>
      {note && <span className="text-sm text-muted">{note}</span>}
    </div>
  );
}

const NO_RATE_NOTE = `No FX rate yet to convert every loan Account to ${BASE_CURRENCY}.`;

/** Why the Loan-to-value is not shown, if it is not. */
function loanToValueNote(summary: RealEstateSummary): string | null {
  if (summary.loanToValue !== null) return null;
  return summary.equityMinor === null ? NO_RATE_NOTE : 'No value on this date.';
}

/**
 * The Real Estate's Equity (its value less its Mortgages' Outstanding balance) and its
 * Loan-to-value, on the page's date. Shown only when a Mortgage names it.
 */
export function EquityFigures({ summary, fmt }: { summary: RealEstateSummary; fmt: Formatter }) {
  if (summary.mortgages.length === 0) return null;
  return (
    <>
      <Figure id="equity" label="Equity" note={summary.equityMinor === null ? NO_RATE_NOTE : null}>
        <WholeChf minor={summary.equityMinor} fmt={fmt} />
      </Figure>
      <Figure id="loan-to-value" label="Loan-to-value" note={loanToValueNote(summary)}>
        {summary.loanToValue === null ? (
          <span className="text-muted">—</span>
        ) : (
          fmt.percent(summary.loanToValue)
        )}
      </Figure>
    </>
  );
}

/** The Mortgages secured on the Real Estate, each linking to its page, with its Outstanding balance. */
export function SecuredMortgagesSection({
  summary,
  fmt,
}: {
  summary: RealEstateSummary;
  fmt: Formatter;
}) {
  return (
    <section aria-labelledby="mortgages" className="flex flex-col gap-3">
      <h2 id="mortgages" className={SECTION_TITLE_CLASS}>
        Mortgages
      </h2>
      {summary.mortgages.length === 0 ? (
        <p className="text-sm text-muted">
          No Mortgage is secured on it. Choose it as a Mortgage&rsquo;s Real Estate on that
          Mortgage&rsquo;s page.
        </p>
      ) : (
        <div className={`${CARD_CLASS} relative overflow-x-auto`}>
          <table aria-label="Mortgages" className="w-full text-sm">
            <thead className="border-b border-rule">
              <tr>
                <th className={HEAD_CELL}>Mortgage</th>
                <th className={NUMBER_HEAD_CELL}>Outstanding balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {summary.mortgages.map((mortgage) => (
                <tr key={mortgage.id}>
                  <td className="px-3 py-2">
                    <Link
                      href={mortgagePath(mortgage.id)}
                      className={`font-medium ${ROW_LINK_CLASS}`}
                    >
                      {mortgage.name}
                    </Link>
                  </td>
                  <td className={NUMBER_CELL}>
                    <WholeChf minor={mortgage.outstandingBalanceMinor} fmt={fmt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
