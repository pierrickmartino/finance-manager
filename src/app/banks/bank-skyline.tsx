'use client';

import { owedOf } from '@/lib/mortgages/owed';
import { TotalAmount } from '@/components/total-amount';
import { MotionConfig, useReducedMotion } from 'motion/react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { EditDrawer } from '@/components/edit-drawer';
import { useFormatter } from '@/components/formatter-provider';
import {
  HEADLINE_AMOUNT_CLASS,
  SMALL_BUTTON_CLASS,
  FIGURE_LABEL_CLASS,
} from '@/components/surface';
import { minWidthQuery } from '@/lib/breakpoints';

import { createSharedSubscription } from '@/lib/shared-subscription';
import type { AccountBalance } from '@/server/services/accounts/balances';
import { BankColumn } from './bank-column';
import { BankDetail } from './bank-detail';
import { EditBankForm } from './bank-forms';
import { heldMinor, loansMinor, skylineOf } from './skyline';
import { banksHref, selectBank, type BankSummary } from './view';

const SETTLE = { type: 'spring', stiffness: 260, damping: 32 } as const;
const STILL = { duration: 0 } as const;

/** From here up the open Bank's detail stands in its column; below, under the skyline. */
const WIDE_QUERY = minWidthQuery('xl');

const wideChanges = createSharedSubscription((onChange) => {
  const query = window.matchMedia(WIDE_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
});

/** Whether a column has room for its detail; as if it had while server-rendering. */
const useIsWide = () =>
  useSyncExternalStore(
    wideChanges.subscribe,
    () => window.matchMedia(WIDE_QUERY).matches,
    () => true,
  );

interface BankSkylineProps {
  /** Every Bank, at least one. */
  summaries: BankSummary<AccountBalance>[];
}

/**
 * The Banks page (ADR-0054): a column per Bank, each Account a block as tall as its CHF value, held
 * above the zero line and owed below it. Picking a Bank widens its column into its detail. The open
 * Bank is in the URL (`?bank=`), so it can be linked to and the back button closes it; opening one
 * only changes the URL, reading nothing again, so the column widens at once.
 */
export function BankSkyline({ summaries }: BankSkylineProps) {
  const openParam = useSearchParams().get('bank') ?? undefined;
  const isReduced = useReducedMotion();
  const isWide = useIsWide();
  const [hasLoans, setHasLoans] = useState(false);
  const [pointedBank, setPointedBank] = useState<string | null>(null);
  const [pointedAccount, setPointedAccount] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const open = selectBank(summaries, openParam);
  const openId = open?.bank.id;
  const { zero, columns } = skylineOf(
    summaries.map(({ accounts }) => accounts),
    { hasLoans },
  );

  // With more Banks than fit, the open one may stand out of sight (one just added).
  useEffect(() => {
    const box = scroller.current;
    const column = openId && box?.querySelector<HTMLElement>(`[data-bank="${openId}"]`);
    if (!box || !column) return;
    const isInSight =
      column.offsetLeft >= box.scrollLeft &&
      column.offsetLeft + column.offsetWidth <= box.scrollLeft + box.clientWidth;
    if (!isInSight) box.scrollLeft = column.offsetLeft;
  }, [openId]);

  const go = (id?: string) => {
    setPointedAccount(null);
    window.history.pushState(null, '', banksHref(id));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.defaultPrevented && openId) go();
  };

  const detail = open && (
    <BankDetail
      key={open.bank.id}
      summary={open}
      blocks={columns[summaries.indexOf(open)]!}
      pointedAccount={pointedAccount}
      onPointAccount={setPointedAccount}
    />
  );

  return (
    // Every movement below takes this transition, so reduced motion stills them all, sizes included.
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SETTLE}>
      <div className="flex flex-col gap-5" onKeyDown={onKeyDown}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Readout
            summaries={summaries}
            shown={summaries.find(({ bank }) => bank.id === pointedBank) ?? open}
          />
          <LoansToggle summaries={summaries} hasLoans={hasLoans} onChange={setHasLoans} />
        </div>
        {/* Scrolls by itself when there are more Banks than fit; padded so focus rings show. */}
        <div ref={scroller} className="relative -m-1 overflow-x-auto p-1">
          <ul aria-label="Banks" className="flex gap-1.5 sm:gap-3">
            {summaries.map((summary, i) => (
              <BankColumn
                key={summary.bank.id}
                summary={summary}
                blocks={columns[i]!}
                zero={zero}
                isOpen={summary.bank.id === openId}
                isDimmed={openId !== undefined && summary.bank.id !== openId}
                pointedAccount={pointedAccount}
                onToggle={() => go(summary.bank.id === openId ? undefined : summary.bank.id)}
                onPoint={setPointedBank}
                onPointAccount={setPointedAccount}
              >
                {isWide && summary === open && detail}
              </BankColumn>
            ))}
          </ul>
        </div>
        {!isWide && detail && <div className="border-t border-rule pt-5">{detail}</div>}
      </div>
      {/* Outside the skyline's keys, so the drawer's Escape doesn't also close the Bank. */}
      {open && (
        <EditDrawer key={open.bank.id} kind="bank" title="Edit Bank">
          <EditBankForm bank={open.bank} />
        </EditDrawer>
      )}
    </MotionConfig>
  );
}

interface ReadoutProps {
  summaries: BankSummary<AccountBalance>[];
  /** The Bank pointed at, else the open one. */
  shown: BankSummary<AccountBalance> | null;
}

/** The CHF total of every Bank, or the shown Bank's with its share of what they hold. */
function Readout({ summaries, shown }: ReadoutProps) {
  const fmt = useFormatter();
  const heldByAll = summaries.reduce((total, { accounts }) => total + heldMinor(accounts), 0);
  const held = shown ? heldMinor(shown.accounts) : 0;
  const read = shown ? [shown] : summaries;
  const totalMinor = read.reduce((total, { chfMinor }) => total + chfMinor, 0);
  const missingRates = read.reduce((total, summary) => total + summary.missingRates, 0);
  return (
    <div className="min-w-0">
      <p className={`truncate ${FIGURE_LABEL_CLASS}`}>
        {shown
          ? shown.bank.name
          : `${summaries.length} Bank${summaries.length === 1 ? '' : 's'} together`}
        {held > 0 && ` · ${fmt.percent(held / heldByAll)} of what your Banks hold`}
      </p>
      <p className={HEADLINE_AMOUNT_CLASS}>
        <TotalAmount minor={totalMinor} fmt={fmt} isRolling />
      </p>
      {missingRates > 0 && (
        <p className="text-xs text-warning">
          {missingRates} Account{missingRates === 1 ? '' : 's'} without an FX rate left out
        </p>
      )}
    </div>
  );
}

interface LoansToggleProps {
  summaries: BankSummary<AccountBalance>[];
  hasLoans: boolean;
  onChange: (hasLoans: boolean) => void;
}

/** Draws the loan Accounts or leaves them out, saying what they come to; nothing without any. */
function LoansToggle({ summaries, hasLoans, onChange }: LoansToggleProps) {
  const fmt = useFormatter();
  const totalMinor = summaries.reduce((total, { accounts }) => total + loansMinor(accounts), 0);
  if (totalMinor === 0) return null;
  return (
    <div className="flex items-center gap-3 text-xs text-muted">
      <span className="tabular-nums">
        Loans <TotalAmount minor={owedOf(totalMinor)} fmt={fmt} />
        {!hasLoans && ', not drawn'}
      </span>
      <button
        type="button"
        aria-pressed={hasLoans}
        onClick={() => onChange(!hasLoans)}
        className={`touch-target ${SMALL_BUTTON_CLASS}`}
      >
        Draw loans
      </button>
    </div>
  );
}
