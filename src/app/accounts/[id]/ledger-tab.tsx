import Link from 'next/link';
import { ledgerTransactionsHref } from '@/lib/accounts/links';
import type { PeriodPreset } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import { getServiceContext } from '@/server/app-context';
import type { Account } from '@/server/services/accounts';
import { readLedger } from '@/server/services/accounts/ledger';
import { LedgerEmpty } from './ledger-empty';
import { LedgerPeriodControl } from './ledger-period-control';
import { LedgerTable } from './ledger-table';

interface LedgerTabProps {
  account: Account;
  /** The Period preset in the URL; none for the one the Ledger opens on. */
  preset: PeriodPreset | undefined;
  fmt: Formatter;
}

/** The Account page's Ledger tab, read over its own Period preset. */
export async function LedgerTab({ account, preset, fmt }: LedgerTabProps) {
  const ledger = await readLedger(await getServiceContext(), { accountId: account.id, preset });
  if (ledger.mode === 'empty') return <LedgerEmpty account={account} />;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <LedgerPeriodControl
          key={ledger.preset}
          accountId={account.id}
          preset={ledger.preset}
          presets={ledger.presets}
          today={ledger.period.to}
        />
        <Link
          href={ledgerTransactionsHref(account.id, ledger.period)}
          className="text-sm underline"
        >
          Open in Transactions list
        </Link>
      </div>
      <LedgerTable ledger={ledger} fmt={fmt} />
    </div>
  );
}
