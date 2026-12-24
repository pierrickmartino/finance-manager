import { ROW_LINK_CLASS } from '@/components/surface';
import Link from 'next/link';
import {
  DATA_CELL_CLASS as CELL,
  DATA_HEAD_CLASS as HEAD,
  DATA_PHONE_LINE_CLASS,
  DATA_WIDE_CLASS as WIDE,
  DataTable,
} from '@/components/data-table';
import type { Formatter } from '@/lib/format';
import type { Import } from '@/server/services/imports';
import { NAV_FORWARD } from '@/components/nav-transition';

interface ImportsTableProps {
  imports: Import[];
  fmt: Formatter;
}

/** Past Imports of one Account (spec 32): date, file, counts, reconciliation result. */
export function ImportsTable({ imports, fmt }: ImportsTableProps) {
  if (imports.length === 0) return <p className="text-sm text-muted">No Imports yet.</p>;
  return (
    <DataTable
      label="Imports"
      head={
        <>
          <th className={`${WIDE} ${HEAD}`}>Imported on</th>
          <th className={HEAD}>File</th>
          <th className={`${WIDE} ${HEAD}`}>Period</th>
          <th className={`${WIDE} ${HEAD} text-right`}>Added</th>
          <th className={`${WIDE} ${HEAD} text-right`}>Skipped</th>
          <th className={HEAD}>Reconciliation</th>
        </>
      }
    >
      {imports.map((row) => {
        const period =
          row.statementFrom && row.statementTo
            ? `${fmt.date(row.statementFrom)} – ${fmt.date(row.statementTo)}`
            : '—';
        return (
          <tr key={row.id}>
            <td className={`${WIDE} ${CELL} whitespace-nowrap text-muted tabular-nums`}>
              {fmt.date(row.importedAt)}
            </td>
            <td className={`${CELL} break-words`}>
              <Link
                transitionTypes={NAV_FORWARD}
                href={`/accounts/${row.accountId}/imports/${row.id}`}
                className={`font-medium ${ROW_LINK_CLASS}`}
              >
                {row.fileName}
              </Link>
              <div className={`${DATA_PHONE_LINE_CLASS} tabular-nums`}>
                {period} · {row.addedCount} added
                {row.linkedCount > 0 && ` · ${row.linkedCount} linked`}
              </div>
            </td>
            <td className={`${WIDE} ${CELL} whitespace-nowrap tabular-nums`}>{period}</td>
            <td className={`${WIDE} ${CELL} text-right tabular-nums`}>
              {row.addedCount}
              {row.linkedCount > 0 && ` + ${row.linkedCount} linked`}
            </td>
            <td className={`${WIDE} ${CELL} text-right tabular-nums`}>{row.duplicateCount}</td>
            <td
              className={`${CELL} ${row.reconciliationStatus === 'ok' ? '' : 'font-medium text-warning'}`}
            >
              {row.reconciliationStatus === 'ok' ? 'Reconciled' : 'Mismatch'}
              {row.undoneAt && ' · Undone'}
            </td>
          </tr>
        );
      })}
    </DataTable>
  );
}
