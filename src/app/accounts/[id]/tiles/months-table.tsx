import type { ReactNode } from 'react';
import type { Formatter } from '@/lib/format';
import type { LedgerMonth } from '@/server/services/accounts/ledger';
import { monthNote } from '../ledger-display';

export interface MonthColumn {
  label: string;
  cell: (month: LedgerMonth) => ReactNode;
}

interface MonthsTableProps {
  label: string;
  months: readonly LedgerMonth[];
  columns: readonly MonthColumn[];
  fmt: Formatter;
}

/** A chart's figures as text: the Period's months, latest first, a partial one saying so. */
export function MonthsTable({ label, months, columns, fmt }: MonthsTableProps) {
  return (
    <table aria-label={label} className="w-full text-sm">
      <thead className="text-xs text-muted">
        <tr>
          <th className="py-2 text-left font-medium">Month</th>
          {columns.map((column) => (
            <th key={column.label} className="py-2 pl-3 text-right font-medium">
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-rule border-t border-rule">
        {months.toReversed().map((month) => (
          <tr key={month.key}>
            <th scope="row" className="py-2 text-left font-medium">
              {fmt.period(month.key)}
              {monthNote(month) && (
                <span className="font-normal text-muted"> · {monthNote(month)}</span>
              )}
            </th>
            {columns.map((column) => (
              <td key={column.label} className="py-2 pl-3 text-right tabular-nums">
                {column.cell(month)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
