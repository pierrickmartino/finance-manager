import type { Formatter } from '@/lib/format';
import { getServiceContext } from '@/server/app-context';
import type { Account } from '@/server/services/accounts';
import { readLedger } from '@/server/services/accounts/ledger';
import { LedgerEmpty } from './ledger-empty';
import { LedgerTable } from './ledger-table';

/** The Account page's Ledger tab, read over "Last 30 days". */
export async function LedgerTab({ account, fmt }: { account: Account; fmt: Formatter }) {
  const ledger = await readLedger(await getServiceContext(), {
    accountId: account.id,
    preset: 'rolling-30-days',
  });
  if (ledger.mode === 'empty') return <LedgerEmpty account={account} />;
  return <LedgerTable ledger={ledger} fmt={fmt} />;
}
