import type { Formatter } from '@/lib/format';
import type { Ledger } from '@/server/services/accounts/ledger';

interface LedgerSummaryProps {
  ledger: Ledger;
  fmt: Formatter;
}

/**
 * The Period at a glance: its money in and money out beside the opening and closing balances.
 * There is no Comparison period: the opening balance is the comparison.
 */
export function LedgerSummary({ ledger, fmt }: LedgerSummaryProps) {
  const { currency } = ledger.account;
  const amount = (minor: number) => fmt.amount(minor, { currency });
  const figures = [
    { label: 'Opening balance', value: amount(ledger.opening.balanceMinor), tone: '' },
    { label: 'Money in', value: amount(ledger.moneyInMinor), tone: 'text-positive' },
    { label: 'Money out', value: amount(ledger.moneyOutMinor), tone: '' },
    { label: 'Closing balance', value: amount(ledger.closing.balanceMinor), tone: '' },
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
      {figures.map(({ label, value, tone }) => (
        <div key={label} className="flex flex-col">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className={`font-semibold tabular-nums ${tone}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
