import type { EurFxRateCard, RatePoint } from '@/lib/analytics/cards';
import type { ServiceContext } from '../context';
import { getRateStatus, loadStoredRates, type StoredRate } from '../fx';
import type { AnalyticsReading } from './reading';

/**
 * Analytics' EUR FX rate (GLOSSARY: EUR FX rate Card): the stored ECB rate of EUR, CHF per 1 EUR,
 * over the reading. A point per publication day in it, and no other, so weekends and holidays
 * invent no flat stretch; its start is the rate in effect on its first day (that day's or the
 * most recent earlier, the basis the FX effect values opening balances against), else the first
 * rate in it; its end the newest rate on or before today. When the rates are Stale, it carries
 * the FX rate status's reason, the one behind the Accounts page's notice, so the two agree. Read
 * through the FX service; nothing is fetched or stored here.
 */

export const EUR_FX_RATE = 'EUR FX rate';

const EUR = 'EUR';

/** The decimals the change is worked out to, exactly, before it becomes a number. */
const CHANGE_DIGITS = 12;

const DECIMAL = /^(\d+)(?:\.(\d+))?$/;

/** Decimal text as an integer and its power of ten: "0.9412" → 9412n, 4. */
function scaled(text: string): { units: bigint; digits: number } {
  const match = DECIMAL.exec(text);
  if (!match) throw new Error(`FX rate must be a positive decimal, got "${text}"`);
  const fraction = match[2] ?? '';
  return { units: BigInt(match[1]! + fraction), digits: fraction.length };
}

/**
 * end ÷ start − 1, worked out on the decimal text (so 0.9306 ÷ 0.94 − 1 is −0.01, not
 * −0.010000000000000009), rounded half away from zero to `CHANGE_DIGITS` decimals.
 */
export function rateChange(start: string, end: string): number {
  const from = scaled(start);
  const to = scaled(end);
  const digits = Math.max(from.digits, to.digits);
  const fromUnits = from.units * 10n ** BigInt(digits - from.digits);
  const toUnits = to.units * 10n ** BigInt(digits - to.digits);
  const numerator = (toUnits - fromUnits) * 10n ** BigInt(CHANGE_DIGITS);
  const magnitude = numerator < 0n ? -numerator : numerator;
  let quotient = magnitude / fromUnits;
  if ((magnitude % fromUnits) * 2n >= fromUnits) quotient += 1n;
  return Number(`${numerator < 0n ? '-' : ''}${quotient}e-${CHANGE_DIGITS}`);
}

const pointOf = (rate: StoredRate): RatePoint => ({ date: rate.date, rate: rate.rateToChf });

export async function eurFxRate(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<EurFxRateCard> {
  // Every rate on or before today from the last one before the Period: none are stored ahead.
  const [rates, status] = await Promise.all([
    loadStoredRates(ctx, { currency: EUR, from: reading.from, to: reading.to }),
    getRateStatus(ctx),
  ]);
  const points = rates.filter((rate) => rate.date >= reading.from).map(pointOf);
  const first = rates[0];
  const last = rates.at(-1);
  const start = first ? pointOf(first) : null;
  const end = last ? pointOf(last) : null;
  return {
    id: 'eur-fx-rate',
    name: EUR_FX_RATE,
    isEmpty: start === null,
    unconvertedCount: 0,
    from: reading.from,
    to: reading.to,
    points,
    start,
    end,
    change: start && end ? rateChange(start.rate, end.rate) : null,
    staleReason: status.staleReason,
  };
}
