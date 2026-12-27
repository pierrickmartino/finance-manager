import { owedOf } from '@/lib/mortgages/owed';
import { KeyFigure } from '@/components/key-figures';
import {
  DATA_CELL_CLASS,
  DATA_HEAD_CLASS,
  DATA_NUMBER_CLASS,
  DATA_NUMBER_HEAD_CLASS,
  DataTable,
} from '@/components/data-table';
import Link from 'next/link';
import { SECTION_TITLE_CLASS, ROW_LINK_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { mortgagePath } from '@/lib/mortgages/links';
import { wholeChf } from '@/lib/real-estate/format';
import { BASE_CURRENCY } from '@/lib/currency';
import type { RealEstateSummary } from '@/server/services/mortgages';

/** Whole CHF, as every Real Estate amount is shown; a dash when unknown. */
function WholeChf({ minor, fmt }: { minor: number | null; fmt: Formatter }) {
  if (minor === null) return <span className="text-muted">—</span>;
  return <>{wholeChf(minor, fmt)}</>;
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
      <KeyFigure
        id="equity"
        label="Equity"
        note={summary.equityMinor === null ? NO_RATE_NOTE : null}
      >
        <WholeChf minor={summary.equityMinor} fmt={fmt} />
      </KeyFigure>
      <KeyFigure id="loan-to-value" label="Loan-to-value" note={loanToValueNote(summary)}>
        {summary.loanToValue === null ? (
          <span className="text-muted">—</span>
        ) : (
          fmt.percent(summary.loanToValue)
        )}
      </KeyFigure>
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
        <DataTable
          label="Mortgages"
          empty="No Mortgage is secured on it."
          head={
            <>
              <th className={DATA_HEAD_CLASS}>Mortgage</th>
              <th className={DATA_NUMBER_HEAD_CLASS}>Outstanding balance</th>
            </>
          }
        >
          {summary.mortgages.map((mortgage) => (
            <tr key={mortgage.id}>
              <td className={DATA_CELL_CLASS}>
                <Link
                  href={mortgagePath(mortgage.id)}
                  className={`touch-target font-medium ${ROW_LINK_CLASS}`}
                >
                  {mortgage.name}
                </Link>
              </td>
              <td className={DATA_NUMBER_CLASS}>
                <WholeChf
                  minor={
                    mortgage.outstandingBalanceMinor === null
                      ? null
                      : owedOf(mortgage.outstandingBalanceMinor)
                  }
                  fmt={fmt}
                />
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </section>
  );
}
