import { BADGE_CLASS, STATEMENT_HEADLINE_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import type { LedgerStatementBalanceRow } from '@/server/services/accounts/ledger';

/** How many checks the tile lists. */
const GLANCE_CHECKS = 4;

interface StatementBalancesProps {
  /** The Period's Statement balances, latest first. */
  checks: readonly LedgerStatementBalanceRow[];
  currency: string;
  fmt: Formatter;
}

interface StatementBalancesGlanceProps extends StatementBalancesProps {
  /** Balance snapshots that differ on a day outside the Period: never hidden by the choice of it. */
  mismatchesElsewhere: number;
}

const keyOf = (check: LedgerStatementBalanceRow) => `${check.source}-${check.date}`;

export function StatementBalancesGlance({
  checks,
  mismatchesElsewhere,
  currency,
  fmt,
}: StatementBalancesGlanceProps) {
  const agreeing = checks.filter((check) => !check.isMismatch).length;
  return (
    <div className="flex flex-col gap-3 text-sm">
      {checks.length === 0 ? (
        <p className="text-muted">No Statement balances in this Period.</p>
      ) : (
        <p>
          <span className={STATEMENT_HEADLINE_CLASS}>
            {agreeing} of {checks.length}
          </span>{' '}
          <span className="text-muted">agree</span>
        </p>
      )}
      {mismatchesElsewhere > 0 && (
        <p className="text-warning">
          {mismatchesElsewhere === 1
            ? '1 Balance snapshot differs outside this Period.'
            : `${mismatchesElsewhere} Balance snapshots differ outside this Period.`}
        </p>
      )}
      <ul className="flex flex-col gap-2.5">
        {checks.slice(0, GLANCE_CHECKS).map((check) => (
          <li key={keyOf(check)} className="flex items-center justify-between gap-3">
            <span className="text-muted tabular-nums">{fmt.date(check.date)}</span>
            <span className={check.isMismatch ? BADGE_CLASS.warning : BADGE_CLASS.neutral}>
              {check.isMismatch
                ? `Differs by ${fmt.amount(check.differenceMinor, { currency })}`
                : 'Agrees'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const SOURCE_TEXT: Record<LedgerStatementBalanceRow['source'], string> = {
  import: 'Import',
  snapshot: 'Balance snapshot',
};

export function StatementBalancesTable({ checks, currency, fmt }: StatementBalancesProps) {
  if (checks.length === 0) {
    return <p className="text-sm text-muted">No Statement balances in this Period.</p>;
  }
  const amount = (minor: number) => fmt.amount(minor, { currency, hasCurrencyCode: false });
  const figure = 'py-2 pl-3 text-right tabular-nums';
  return (
    <table aria-label="Statement balances" className="w-full text-sm">
      <thead className="text-xs text-muted">
        <tr>
          <th className="py-2 text-left font-medium">Date</th>
          <th className="py-2 text-right font-medium">Statement balance</th>
          <th className="py-2 pl-3 text-right font-medium">Computed</th>
          <th className="py-2 pl-3 text-right font-medium">Difference</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-rule border-t border-rule">
        {checks.map((check) => (
          <tr key={keyOf(check)}>
            <th scope="row" className="py-2 text-left font-normal">
              <span className="tabular-nums">{fmt.date(check.date)}</span>
              <span className="block text-xs text-muted">{SOURCE_TEXT[check.source]}</span>
            </th>
            <td className={figure}>{amount(check.balanceMinor)}</td>
            <td className={figure}>{amount(check.computedMinor)}</td>
            <td className={`${figure} ${check.isMismatch ? 'text-warning' : 'text-muted'}`}>
              {amount(check.differenceMinor)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
