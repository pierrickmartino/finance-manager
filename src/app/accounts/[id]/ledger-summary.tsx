import type { Formatter } from '@/lib/format';
import type { Ledger } from '@/server/services/accounts/ledger';
import type { ChfValue } from '@/server/services/fx';
import { amountTone } from './ledger-cells';
import { ChfLine } from './ledger-chf';
import { accountOpeningMinor, showsMoneyInOut } from './ledger-display';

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
  /** Left out on a phone, where the headline and the table's first and last rows say it already. */
  isWideOnly?: boolean;
}

/**
 * The Period at a glance: its money in and money out beside the opening and closing balances,
 * those with their CHF value for a non-CHF Account. When the Account opens within the Period, its
 * opening balance stands as its own figure ("Account opened"), so the figures add up: opening +
 * Account opened + money in + money out = closing. A snapshot-only Ledger has no money in or out
 * (its changes are no Transactions): its balances stand alone. There is no Comparison period: the
 * opening balance is the comparison.
 */
export function LedgerSummary({ ledger, fmt }: LedgerSummaryProps) {
  const { currency } = ledger.account;
  const { chf } = ledger;
  const isWideOnly = showsMoneyInOut(ledger.mode);
  const opened = showsMoneyInOut(ledger.mode) ? accountOpeningMinor(ledger.rows) : null;
  const money: Figure[] = showsMoneyInOut(ledger.mode)
    ? [
        ...(opened === null
          ? []
          : [{ label: 'Account opened', minor: opened, tone: amountTone(opened) }]),
        {
          label: 'Money in',
          minor: ledger.moneyInMinor,
          tone: amountTone(ledger.moneyInMinor, 'text-positive'),
        },
        {
          label: 'Money out',
          minor: -ledger.moneyOutMinor || 0,
          tone: amountTone(ledger.moneyOutMinor),
        },
      ]
    : [];
  const figures: Figure[] = [
    {
      label: 'Opening balance',
      minor: ledger.opening.balanceMinor,
      tone: '',
      isWideOnly,
      ...(chf && { chf: chf.opening }),
    },
    ...money,
    {
      label: 'Closing balance',
      minor: ledger.closing.balanceMinor,
      tone: '',
      isWideOnly,
      ...(chf && { chf: chf.closing }),
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:flex sm:flex-wrap sm:gap-x-10">
      {figures.map(({ label, minor, tone, chf: value, isWideOnly: isHiddenOnPhone }) => (
        <div key={label} className={`flex-col ${isHiddenOnPhone ? 'hidden sm:flex' : 'flex'}`}>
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
