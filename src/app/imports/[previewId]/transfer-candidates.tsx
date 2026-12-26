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
import { NOT_A_TRANSFER, TRANSFER_FIELD_PREFIX } from '../transfer-decisions';
import { UnlessLinked } from './import-choices';
import { SECTION_TITLE_CLASS } from '@/components/surface';

interface TransferCandidatesProps {
  entries: PreviewEntry[];
  currency: string;
  fmt: Formatter;
}

/**
 * Transfer candidates (spec 83-87): for each entry, the Transactions on other Accounts that may
 * be its other side, best first, plus "Not a Transfer". The IBAN match is pre-selected; nothing
 * is linked unless the commit is submitted with a candidate chosen. Rendered inside the commit
 * form, so the choices are submitted with it.
 */
export function TransferCandidates({ entries, currency, fmt }: TransferCandidatesProps) {
  const withCandidates = entries.filter((entry) => entry.transferCandidates.length > 0);
  if (withCandidates.length === 0) return null;
  return (
    <section aria-labelledby="transfer-candidates" className="flex flex-col gap-2">
      <h2 id="transfer-candidates" className={SECTION_TITLE_CLASS}>
        Possible Transfers
      </h2>
      <p className="text-sm text-ink-soft">
        These entries may be money moving between your own Accounts. Choose the other side to link
        them as a Transfer: it gets no Category and is left out of income and expense. Rules
        don&apos;t apply to Transfers.
      </p>
      {withCandidates.map((entry) => {
        const name = `${TRANSFER_FIELD_PREFIX}${entry.fingerprint}`;
        const hasPreselection = entry.transferCandidates.some((c) => c.isPreselected);
        const label = `${fmt.date(entry.bookingDate)} ${fmt.amount(entry.amountMinor, { currency, hasPlus: true })}`;
        return (
          <UnlessLinked key={entry.fingerprint} fingerprint={entry.fingerprint}>
            <fieldset
              aria-label={`Transfer for ${entry.bankReference ?? label}`}
              className="flex flex-col gap-2 rounded-md border border-info p-3"
            >
              <legend className="px-1 text-sm font-medium">
                {label} · {entry.counterpartyName ?? entry.rawDescription}
              </legend>
              <DataTable
                label={`Possible other sides of ${label}`}
                empty="No other side found."
                isPlain
                head={
                  <>
                    <th className={DATA_HEAD_CLASS}>Link with</th>
                    <th className={DATA_HEAD_CLASS}>Account</th>
                    <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Date</th>
                    <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Description</th>
                    <th className={DATA_NUMBER_HEAD_CLASS}>Amount</th>
                  </>
                }
              >
                {entry.transferCandidates.map(({ transaction, isPreselected, isIbanMatch }) => (
                  <tr key={transaction.id}>
                    <td className={DATA_CELL_CLASS}>
                      <label className="flex items-center gap-1">
                        <input
                          type="radio"
                          name={name}
                          value={transaction.id}
                          defaultChecked={isPreselected}
                          aria-label={`Link with ${transaction.accountName} ${fmt.date(transaction.bookingDate)}`}
                        />
                        {isIbanMatch && <span className="text-xs text-info">IBAN match</span>}
                      </label>
                    </td>
                    <td className={DATA_CELL_CLASS}>
                      {transaction.accountName}
                      <div className={`${DATA_PHONE_LINE_CLASS} tabular-nums`}>
                        {fmt.date(transaction.bookingDate)} ·{' '}
                        {transaction.counterpartyName ?? transaction.rawDescription}
                      </div>
                    </td>
                    <td className={`${DATA_WIDE_CLASS} ${DATA_DATE_CLASS}`}>
                      {fmt.date(transaction.bookingDate)}
                    </td>
                    <td className={`${DATA_WIDE_CLASS} ${DATA_CELL_CLASS}`}>
                      {transaction.counterpartyName ?? transaction.rawDescription}
                      <div className="font-mono text-xs text-muted">
                        {transaction.bankReference ?? 'No reference'}
                      </div>
                    </td>
                    <td className={`${DATA_NUMBER_CLASS} font-medium`}>
                      <TransactionAmount
                        minor={transaction.amountMinor}
                        currency={transaction.currency}
                        fmt={fmt}
                      />
                    </td>
                  </tr>
                ))}
              </DataTable>
              <label className="flex items-center gap-1 text-sm">
                <input
                  type="radio"
                  name={name}
                  value={NOT_A_TRANSFER}
                  defaultChecked={!hasPreselection}
                />
                Not a Transfer
              </label>
            </fieldset>
          </UnlessLinked>
        );
      })}
    </section>
  );
}
