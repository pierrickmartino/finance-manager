import type { Formatter } from '@/lib/format';
import type { Ledger } from '@/server/services/accounts/ledger';
import type { ChfValue } from '@/server/services/fx';
import { ChfLine } from './ledger-chf';
import { showsMoneyInOut } from './ledger-display';

interface LedgerSummaryProps {
  ledger: Ledger;
  fmt: Formatter;
}

interface Figure {
  label: string;
  minor: number;
  tone: string;
  /** Its CHF value (null: no FX rate); left out for a CHF Account or a money figure. */
  chf?: ChfValue | null;
}

/**
 * The Period at a glance: its money in and money out beside the opening and closing balances,
 * those with their CHF value for a non-CHF Account. A snapshot-only Ledger has no money in or
 * out (its changes are no Transactions): its balances stand alone. There is no Comparison
 * period: the opening balance is the comparison.
 */
export function LedgerSummary({ ledger, fmt }: LedgerSummaryProps) {
  const { currency } = ledger.account;
  const { chf } = ledger;
  const money: Figure[] = showsMoneyInOut(ledger.mode)
    ? [
        { label: 'Money in', minor: ledger.moneyInMinor, tone: 'text-positive' },
        { label: 'Money out', minor: ledger.moneyOutMinor, tone: '' },
      ]
    : [];
  const figures: Figure[] = [
    {
      label: 'Opening balance',
      minor: ledger.opening.balanceMinor,
      tone: '',
      ...(chf && { chf: chf.opening }),
    },
    ...money,
    {
      label: 'Closing balance',
      minor: ledger.closing.balanceMinor,
      tone: '',
      ...(chf && { chf: chf.closing }),
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
      {figures.map(({ label, minor, tone, chf: value }) => (
        <div key={label} className="flex flex-col">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className={`font-semibold tabular-nums ${tone}`}>
            {fmt.amount(minor, { currency })}
            {value !== undefined && <ChfLine chf={value} fmt={fmt} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}
