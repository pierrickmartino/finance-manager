import { TransactionAmount } from '@/components/transaction-amount';
import {
  DATA_DATE_CLASS,
  DATA_CELL_CLASS,
  DATA_HEAD_CLASS,
  DATA_WIDE_CLASS,
  DATA_PHONE_LINE_CLASS,
  DATA_NUMBER_CLASS,
  DATA_NUMBER_HEAD_CLASS,
  DataTable,
} from '@/components/data-table';
import type { Formatter } from '@/lib/format';
import type { PreviewEntry } from '@/server/services/imports';
import { NEAR_DUPLICATE_FIELD_PREFIX } from '../near-duplicate-decisions';
import { CHOICE_LABEL_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';

interface Side {
  bookingDate: string;
  amountMinor: number;
  counterpartyName: string | null;
  paymentReference: string | null;
  bankReference: string | null;
  rawDescription: string;
}

interface NearDuplicatesProps {
  entries: PreviewEntry[];
  currency: string;
  fmt: Formatter;
}

function SideCells({ side, currency, fmt }: { side: Side; currency: string; fmt: Formatter }) {
  return (
    <>
      <td className={`${DATA_WIDE_CLASS} ${DATA_DATE_CLASS}`}>{fmt.date(side.bookingDate)}</td>
      <td className={DATA_CELL_CLASS}>
        {side.counterpartyName ?? side.rawDescription}
        {side.paymentReference && <div className="text-xs text-muted">{side.paymentReference}</div>}
        <div className="font-mono text-xs text-muted">{side.bankReference ?? 'No reference'}</div>
        <div className={`${DATA_PHONE_LINE_CLASS} tabular-nums`}>{fmt.date(side.bookingDate)}</div>
      </td>
      <td className={`${DATA_NUMBER_CLASS} font-medium`}>
        <TransactionAmount minor={side.amountMinor} currency={currency} fmt={fmt} />
      </td>
    </>
  );
}

/**
 * Near-duplicates (spec 22), each next to the Transaction the Account already holds with the
 * same date and amount, with a keep or skip choice (skip by default). Rendered inside the
 * commit form, so the choices are submitted with it.
 */
export function NearDuplicates({ entries, currency, fmt }: NearDuplicatesProps) {
  if (entries.length === 0) return null;
  return (
    <section aria-labelledby="near-duplicates" className="flex flex-col gap-2">
      <h2 id="near-duplicates" className={SECTION_TITLE_CLASS}>
        Possible duplicates
      </h2>
      <p className="text-sm text-ink-soft">
        These entries have the same date and amount as a Transaction already on this Account, but a
        different reference. Keep the ones that are really new. Skipped ones are not imported.
      </p>
      {entries.map((entry) => (
        <fieldset
          key={entry.fingerprint}
          className="flex flex-col gap-2 rounded-md border border-warning-rule p-3"
        >
          <legend className="px-1 text-sm font-medium">
            {entry.bankReference ?? entry.counterpartyName ?? fmt.date(entry.bookingDate)}
          </legend>
          <DataTable
            label={`Possible duplicate ${entry.fingerprint}`}
            empty="Nothing to compare."
            isPlain
            head={
              <>
                <th className={DATA_HEAD_CLASS}></th>
                <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Date</th>
                <th className={DATA_HEAD_CLASS}>Counterparty</th>
                <th className={DATA_NUMBER_HEAD_CLASS}>Amount</th>
              </>
            }
          >
            <tr>
              <th scope="row" className={`${DATA_CELL_CLASS} font-medium`}>
                In this file
              </th>
              <SideCells side={entry} currency={currency} fmt={fmt} />
            </tr>
            {entry.nearDuplicates.map((existing) => (
              <tr key={existing.id} className="text-ink-soft">
                <th scope="row" className={`${DATA_CELL_CLASS} font-medium`}>
                  Already on the Account
                </th>
                <SideCells side={existing} currency={currency} fmt={fmt} />
              </tr>
            ))}
          </DataTable>
          <div className="flex gap-4 text-sm">
            <label className={CHOICE_LABEL_CLASS}>
              <input
                type="radio"
                name={`${NEAR_DUPLICATE_FIELD_PREFIX}${entry.fingerprint}`}
                value="skip"
                defaultChecked
              />
              Skip
            </label>
            <label className={CHOICE_LABEL_CLASS}>
              <input
                type="radio"
                name={`${NEAR_DUPLICATE_FIELD_PREFIX}${entry.fingerprint}`}
                value="keep"
              />
              Keep
            </label>
          </div>
        </fieldset>
      ))}
    </section>
  );
}
