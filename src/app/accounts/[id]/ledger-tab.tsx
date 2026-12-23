import Link from 'next/link';
import { PeriodPendingProvider, PeriodPendingRegion } from '@/app/analytics/period-pending';
import { ledgerTransactionsHref, openTileOf, type AccountTile } from '@/lib/accounts/links';
import { periodDates, presetLabel } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import { getServiceContext } from '@/server/app-context';
import type { Account } from '@/server/services/accounts';
import type { Ledger } from '@/server/services/accounts/ledger';
import { readLedgerSpending } from '@/server/services/accounts/ledger-spending';
import type { SnapshotCheck } from '@/server/services/balance-snapshots';
import { ledgerDetailList } from '../../transactions/[id]/detail-list';
import { loadTransactionView } from '../../transactions/[id]/transaction-view';
import { LedgerDrawerPanel } from './ledger-drawer-panel';
import { LedgerEmpty } from './ledger-empty';
import { LedgerPeriodControl } from './ledger-period-control';
import { LEDGER_END_ID, LedgerTable } from './ledger-table';
import { MismatchNotice } from './mismatch-notice';
import { AccountTiles } from './tiles/account-tiles';

/** A Ledger with more rows than this fills a screen, so its newest ones get a link of their own. */
const LONG_LEDGER_ROWS = 15;

interface LedgerTabProps {
  account: Account;
  /** Read over the Period in the URL, or the one it opens on. */
  ledger: Ledger;
  /** Every Balance snapshot of the Account, each checked against its computed balance. */
  snapshots: SnapshotCheck[];
  /** The Transaction open in the Transaction drawer (`?selected=`, ADR-0024); blank for none. */
  selected: string;
  /** The open tile `?tile=` names, which that drawer goes back to. */
  tile: string;
  fmt: Formatter;
}

/** The Account page's Ledger tab: tiles over one Period, the whole Ledger in the last. */
export async function LedgerTab({
  account,
  ledger,
  snapshots,
  selected,
  tile,
  fmt,
}: LedgerTabProps) {
  if (ledger.mode === 'empty') return <LedgerEmpty account={account} />;
  const ctx = await getServiceContext();
  const list = { accountId: account.id, preset: ledger.preset };
  const [spending, opened] = await Promise.all([
    readLedgerSpending(ctx, account.id, ledger.period),
    selected ? loadTransactionView(ctx, selected, ledgerDetailList(list)) : null,
  ]);
  const controlOf = (openTile?: AccountTile) => (
    <LedgerPeriodControl
      key={ledger.preset}
      accountId={account.id}
      preset={ledger.preset}
      presets={ledger.presets}
      today={ledger.period.to}
      tile={openTile}
    />
  );
  return (
    <PeriodPendingProvider>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {controlOf()}
          <p className="text-sm text-muted">
            <span className="font-medium text-ink-soft">
              {presetLabel(ledger.preset, ledger.period.to)}
            </span>{' '}
            · {periodDates(ledger.period)} · amounts in {account.currency}
          </p>
        </div>
        <PeriodPendingRegion>
          <AccountTiles
            ledger={ledger}
            spending={spending}
            snapshots={snapshots}
            mismatchNotice={<MismatchNotice account={account} snapshots={snapshots} fmt={fmt} />}
            ledgerDetail={
              <LedgerDetail ledger={ledger} selected={opened ? selected : ''} fmt={fmt} />
            }
            controlOf={controlOf}
            fmt={fmt}
          />
        </PeriodPendingRegion>
        {/* After the tiles: a dialog shown later stands above the ones before it. */}
        {opened && (
          <LedgerDrawerPanel
            view={opened}
            fmt={fmt}
            ledger={list}
            tile={openTileOf(new URLSearchParams({ tile })) ?? 'ledger'}
          />
        )}
      </div>
    </PeriodPendingProvider>
  );
}

/** The whole Ledger, with the ways to its newest rows and to the Transactions list. */
function LedgerDetail({
  ledger,
  selected,
  fmt,
}: {
  ledger: Ledger;
  selected: string;
  fmt: Formatter;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {ledger.rows.length > LONG_LEDGER_ROWS && (
          // Oldest first, as a statement reads: the newest rows are at the end.
          <a href={`#${LEDGER_END_ID}`} className="touch-target underline">
            Go to latest
          </a>
        )}
        <Link
          href={ledgerTransactionsHref(ledger.account.id, ledger.period)}
          className="touch-target underline"
        >
          Open in Transactions list
        </Link>
      </div>
      <LedgerTable ledger={ledger} selected={selected} fmt={fmt} />
    </div>
  );
}
