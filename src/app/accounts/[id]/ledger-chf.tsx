import { TEXT_LINK_CLASS } from '@/components/surface';
import Link from 'next/link';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import type { Ledger } from '@/server/services/accounts/ledger';
import type { ChfValue } from '@/server/services/fx';

/** A balance's CHF value with the rate used; nothing without one (`MissingRateNote` says why). */
export function ChfLine({ chf, fmt }: { chf: ChfValue | null; fmt: Formatter }) {
  if (!chf) return null;
  const { amountMinor, rate } = chf;
  return (
    <div className="text-xs font-normal text-muted">
      {fmt.amount(amountMinor, { currency: BASE_CURRENCY })} at {fmt.rate(rate.rateToChf)} (
      {fmt.date(rate.rateDate)})
    </div>
  );
}

/**
 * Says once why a balance of a non-CHF Account has no CHF value, never a zero: no FX rate on its
 * date or before it, with the way to the page that says how current they are. Nothing when both have one.
 */
export function MissingRateNote({ ledger, fmt }: { ledger: Ledger; fmt: Formatter }) {
  const { chf, opening, closing, account } = ledger;
  if (!chf || (chf.opening && chf.closing)) return null;
  // A rate carries forward, so one missing for the closing balance is missing for both.
  const missing = chf.closing ? opening : closing;
  return (
    <p className="text-sm text-pretty text-muted">
      No CHF value for the {chf.closing ? 'opening balance' : 'balances'}: no {account.currency} FX
      rate on or before {fmt.date(missing.date)}.{' '}
      <Link href="/accounts" className={TEXT_LINK_CLASS}>
        See FX rates on Accounts
      </Link>
    </p>
  );
}
