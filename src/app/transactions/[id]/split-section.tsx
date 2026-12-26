import { TransactionAmount } from '@/components/transaction-amount';
import {
  DATA_CELL_CLASS,
  DATA_HEAD_CLASS,
  DATA_WIDE_CLASS,
  DATA_PHONE_LINE_CLASS,
  DATA_NUMBER_CLASS,
  DATA_NUMBER_HEAD_CLASS,
  DataTable,
} from '@/components/data-table';
import type { TrancheChoice } from '@/server/services/mortgages';
import { namedTrancheLabel } from './tranche-naming';
import { ActionForm } from '@/components/action-form';
import { Button, buttonVariants } from '@/components/ui/button';
import { categoryLabel } from '@/lib/classification';
import type { Formatter } from '@/lib/format';
import type { CategoryGroup } from '@/server/services/categories';
import type { PayeeRef } from '@/server/services/payees';
import type { TransactionDetail } from '@/server/services/transactions';
import { splitLineSide, type TransferSideView } from '@/server/services/transfers';
import { splitLabel } from '../transaction-display';
import { removeSplitAction, splitTransactionAction } from './actions';
import { ROW_DISCLOSURE_CLASS, ROW_DISCLOSURE_SUMMARY_CLASS } from './detail-layout';
import { SplitForm } from './split-form';
import { initialSplitDrafts } from './split-lines';
import { LinkTransferForm, TransferCounterpart, UnlinkTransferForm } from './transfer-section';
import { SECTION_TITLE_CLASS, TEXT_LINK_CLASS } from '@/components/surface';

const SUMMARY = `${buttonVariants({ variant: 'secondary' })} inline-block cursor-pointer list-none`;
const SPLIT_HINT = 'Divide the amount into lines that add up to it, each with its own Category.';

/**
 * By Split line id: the line's other side when it is a Transfer side (ADR-0005), else the sides
 * it may be linked with.
 */
export type LineTransfers = Record<
  string,
  { counterpart: TransferSideView | null; options: TransferSideView[] }
>;

interface SplitSectionProps {
  transaction: TransactionDetail;
  groups: CategoryGroup[];
  /** The Payees a Split line may name (ADR-0006). */
  payees: PayeeRef[];
  lineTransfers: LineTransfers;
  /** The Tranches a Split line may name: Mortgage interest, or a repayment of its Account's. */
  tranches?: readonly TrancheChoice[];
  fmt: Formatter;
  /** A Transfer line's other side's detail, within the detail's Transactions list if any. */
  counterpartHref: (transactionId: string) => string;
  /** Classes of the section, e.g. to draw it as a card. */
  className?: string;
  /**
   * In a row of actions (the drawer): an unsplit Transaction shows only Split Transaction,
   * which opens the form as a card under the row.
   */
  isCompact?: boolean;
}

/**
 * The Transaction's Split (ADR-0004): its Split lines, with editing and removing, or the
 * action that splits it. A Transfer can't be split.
 */
export function SplitSection({
  transaction,
  groups,
  payees,
  lineTransfers,
  tranches = [],
  fmt,
  counterpartHref,
  className = 'flex flex-col gap-3',
  isCompact = false,
}: SplitSectionProps) {
  const isSplit = transaction.splitLines.length > 0;
  if (!isSplit && transaction.transferId) return null;
  const transfers = Object.fromEntries(
    Object.entries(lineTransfers).flatMap(([lineId, { counterpart }]) =>
      counterpart
        ? [
            [
              lineId,
              <TransferCounterpart
                key={lineId}
                counterpart={counterpart}
                fmt={fmt}
                href={counterpartHref(counterpart.transaction.id)}
              />,
            ],
          ]
        : [],
    ),
  );
  const form = (
    <SplitForm
      amountMinor={transaction.amountMinor}
      currency={transaction.currency}
      initialLines={initialSplitDrafts(transaction, fmt.settings.numberFormat, payees)}
      groups={groups}
      payees={payees}
      transactionPayee={transaction.payee?.name ?? null}
      transfers={transfers}
      accountId={transaction.accountId}
      tranches={tranches}
      action={splitTransactionAction.bind(null, transaction.id)}
    />
  );

  if (!isSplit && isCompact) {
    return (
      <details className={ROW_DISCLOSURE_CLASS}>
        <summary className={`${SUMMARY} ${ROW_DISCLOSURE_SUMMARY_CLASS}`}>
          Split Transaction
        </summary>
        <div className={`${className} mt-3`}>
          <p className="text-sm text-ink-soft">{SPLIT_HINT}</p>
          {form}
        </div>
      </details>
    );
  }
  return (
    <section aria-labelledby="split" className={className}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="split" className={SECTION_TITLE_CLASS}>
          {splitLabel(transaction) ?? 'Split'}
        </h2>
        {isSplit && (
          <ActionForm
            action={removeSplitAction.bind(null, transaction.id)}
            label="Remove Split"
            confirmMessage="Remove this Split? The Transaction becomes Unclassified."
          >
            <Button type="submit" variant="secondary">
              Remove Split
            </Button>
          </ActionForm>
        )}
      </div>
      {isSplit ? (
        <>
          <SplitLinesTable
            transaction={transaction}
            lineTransfers={lineTransfers}
            fmt={fmt}
            counterpartHref={counterpartHref}
          />
          <details className="w-full">
            <summary className={SUMMARY}>Edit Split</summary>
            <div className="pt-4">{form}</div>
          </details>
        </>
      ) : (
        <details className="w-full">
          <summary className={`${SUMMARY} ${ROW_DISCLOSURE_SUMMARY_CLASS}`}>
            Split Transaction
          </summary>
          <p className="pt-3 text-sm text-ink-soft">{SPLIT_HINT}</p>
          <div className="pt-4">{form}</div>
        </details>
      )}
    </section>
  );
}

type TableProps = Pick<
  SplitSectionProps,
  'transaction' | 'lineTransfers' | 'fmt' | 'counterpartHref'
>;

function SplitLinesTable({ transaction, lineTransfers, fmt, counterpartHref }: TableProps) {
  return (
    <DataTable
      label="Split lines"
      empty="No Split lines."
      isPlain
      head={
        <>
          <th className={DATA_HEAD_CLASS}>Category</th>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Payee</th>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Tags</th>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Note</th>
          <th className={DATA_NUMBER_HEAD_CLASS}>Amount</th>
        </>
      }
    >
      {transaction.splitLines.map((line, index) => {
        const tags = line.tags.map((tag) => tag.name).join(', ');
        return (
          <tr key={line.id}>
            <td className={DATA_CELL_CLASS}>
              <LineClassification
                transactionId={transaction.id}
                accountId={transaction.accountId}
                line={line}
                position={index + 1}
                transfer={lineTransfers[line.id]}
                fmt={fmt}
                counterpartHref={counterpartHref}
              />
              <div className={DATA_PHONE_LINE_CLASS}>
                <LinePayee line={line} />
                {tags && ` · ${tags}`}
                {line.note && ` · ${line.note}`}
              </div>
            </td>
            <td className={`${DATA_WIDE_CLASS} ${DATA_CELL_CLASS}`}>
              <LinePayee line={line} />
            </td>
            <td className={`${DATA_WIDE_CLASS} ${DATA_CELL_CLASS}`}>{tags || '—'}</td>
            <td className={`${DATA_WIDE_CLASS} ${DATA_CELL_CLASS}`}>{line.note ?? '—'}</td>
            <td className={`${DATA_NUMBER_CLASS} font-medium`}>
              <TransactionAmount
                minor={line.amountMinor}
                currency={transaction.currency}
                fmt={fmt}
              />
            </td>
          </tr>
        );
      })}
    </DataTable>
  );
}

/**
 * The Payee a Split line reports under (ADR-0006): its own, or else its Transaction's, shown
 * muted as inherited. A Transfer line has none.
 */
function LinePayee({ line }: { line: TransactionDetail['splitLines'][number] }) {
  if (line.transferId !== null) return <>—</>;
  if (line.payee) return <>{line.payee.name}</>;
  if (!line.reportedPayee) return <>—</>;
  return (
    <span className="text-muted" title="The Transaction's Payee">
      {line.reportedPayee.name}
    </span>
  );
}

interface LineClassificationProps {
  transactionId: string;
  /** The Account the Transaction is on. */
  accountId: string;
  line: TransactionDetail['splitLines'][number];
  /** 1-based, as the Split form numbers lines. */
  position: number;
  transfer: LineTransfers[string] | undefined;
  fmt: Formatter;
  counterpartHref: (transactionId: string) => string;
}

/**
 * A Split line's Category, or its Transfer with the other side (ADR-0005); an unlinked line
 * offers Link as Transfer when there is a side to link it with.
 */
/** The Tranche a line names, as the one it repays or pays Mortgage interest for. */
function LineTranche({
  line,
  accountId,
}: {
  line: LineClassificationProps['line'];
  accountId: string;
}) {
  if (!line.tranche) return null;
  return (
    <span className="text-xs text-muted">
      {namedTrancheLabel(line.tranche, accountId)} {line.tranche.name}
    </span>
  );
}

function LineClassification({
  transactionId,
  accountId,
  line,
  position,
  transfer,
  fmt,
  counterpartHref,
}: LineClassificationProps) {
  if (transfer?.counterpart) {
    return (
      <div className="flex flex-col gap-1">
        <span className="text-info">
          <TransferCounterpart
            counterpart={transfer.counterpart}
            fmt={fmt}
            href={counterpartHref(transfer.counterpart.transaction.id)}
          />
        </span>
        <LineTranche line={line} accountId={accountId} />
        <UnlinkTransferForm
          transactionId={transactionId}
          side={splitLineSide(line.id)}
          label={`Unlink line ${position} Transfer`}
        />
      </div>
    );
  }
  const options = transfer?.options ?? [];
  return (
    <div className="flex flex-col gap-1">
      <span>{line.category ? categoryLabel(line.category) : 'Unclassified'}</span>
      <LineTranche line={line} accountId={accountId} />
      {options.length > 0 && (
        <details>
          <summary className={`text-xs text-muted ${TEXT_LINK_CLASS}`}>Link as Transfer</summary>
          <div className="pt-2">
            <LinkTransferForm
              transactionId={transactionId}
              side={splitLineSide(line.id)}
              options={options}
              fmt={fmt}
              label={`Link line ${position} as Transfer`}
            />
          </div>
        </details>
      )}
    </div>
  );
}
