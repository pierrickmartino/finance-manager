import Link from 'next/link';
import { PeriodPendingProvider, PeriodPendingRegion } from '@/app/analytics/period-pending';
import { ledgerTransactionsHref } from '@/lib/accounts/links';
import type { PeriodPreset } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import { getServiceContext } from '@/server/app-context';
import type { Account } from '@/server/services/accounts';
import { readLedger } from '@/server/services/accounts/ledger';
import { ledgerDetailList } from '../../transactions/[id]/detail-list';
import { loadTransactionView } from '../../transactions/[id]/transaction-view';
import { LedgerDrawerPanel } from './ledger-drawer-panel';
import { LedgerEmpty } from './ledger-empty';
import { LedgerPeriodControl } from './ledger-period-control';
import { LEDGER_END_ID, LedgerTable } from './ledger-table';

/** A Ledger with more rows than this fills a screen, so its newest ones get a link of their own. */
const LONG_LEDGER_ROWS = 15;

interface LedgerTabProps {
  account: Account;
  /** The Period preset in the URL; none for the one the Ledger opens on. */
  preset: PeriodPreset | undefined;
  /** The Transaction open in the Transaction drawer (`?selected=`, ADR-0024); blank for none. */
  selected: string;
  fmt: Formatter;
}

/** The Account page's Ledger tab, read over its own Period preset. */
export async function LedgerTab({ account, preset, selected, fmt }: LedgerTabProps) {
  const ctx = await getServiceContext();
  const ledger = await readLedger(ctx, { accountId: account.id, preset });
  if (ledger.mode === 'empty') return <LedgerEmpty account={account} />;
  const list = { accountId: account.id, preset: ledger.preset };
  const opened = selected ? await loadTransactionView(ctx, selected, ledgerDetailList(list)) : null;
  return (
    <PeriodPendingProvider>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <LedgerPeriodControl
            key={ledger.preset}
            accountId={account.id}
            preset={ledger.preset}
            presets={ledger.presets}
            today={ledger.period.to}
          />
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {ledger.rows.length > LONG_LEDGER_ROWS && (
              // Oldest first, as a statement reads: the newest rows are at the end.
              <a href={`#${LEDGER_END_ID}`} className="touch-target underline">
                Go to latest
              </a>
            )}
            <Link
              href={ledgerTransactionsHref(account.id, ledger.period)}
              className="touch-target underline"
            >
              Open in Transactions list
            </Link>
          </div>
        </div>
        <PeriodPendingRegion>
          <LedgerTable ledger={ledger} selected={opened ? selected : ''} fmt={fmt} />
        </PeriodPendingRegion>
        {opened && <LedgerDrawerPanel view={opened} fmt={fmt} ledger={list} />}
      </div>
    </PeriodPendingProvider>
  );
}
