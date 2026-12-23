import type { Payee, PayeeTotal } from '@/server/services/payees';

/** A Payee as the map draws it: its Payee total over the page's Period. */
export interface MapPayee
  extends Pick<Payee, 'id' | 'name'>, Pick<PayeeTotal, 'totalMinor' | 'transactionCount'> {
  intervals: PayeeTotal['intervals'];
}

/** A Payee with its Payee total, as the map reads them. */
export function mapPayeeOf({ id, name }: Payee, total: PayeeTotal | undefined): MapPayee {
  return {
    id,
    name,
    totalMinor: total?.totalMinor ?? null,
    transactionCount: total?.transactionCount ?? 0,
    intervals: total?.intervals ?? [],
  };
}

/** A Payee's money out over the Period, above zero; 0 when it has none. */
export function moneyOutOf({ totalMinor }: Pick<MapPayee, 'totalMinor'>): number {
  return Math.max(0, -(totalMinor ?? 0));
}

/** What the Payees cost over the Period together, above zero. */
export function totalMoneyOut(payees: readonly MapPayee[]): number {
  return payees.reduce((sum, payee) => sum + moneyOutOf(payee), 0);
}

export interface PayeeSides {
  /** Money out, largest first: what the map draws. */
  out: MapPayee[];
  /** Money in, largest first. */
  into: MapPayee[];
  /** Active, yet with a net of zero: every charge refunded. */
  even: MapPayee[];
  /** Nothing in the Period, in the order given. */
  idle: MapPayee[];
}

/** The Payees by which way their Payee total goes. */
export function payeesBySide(payees: readonly MapPayee[]): PayeeSides {
  const having = (isOn: (totalMinor: number) => boolean) =>
    payees
      .filter(({ totalMinor }) => totalMinor !== null && isOn(totalMinor))
      .sort((a, b) => Math.abs(b.totalMinor ?? 0) - Math.abs(a.totalMinor ?? 0));
  return {
    out: having((total) => total < 0),
    into: having((total) => total > 0),
    even: having((total) => total === 0),
    idle: payees.filter(({ totalMinor }) => totalMinor === null),
  };
}

/**
 * The maps `spenders` (largest first) are drawn on: each keeps the Payees with at least
 * `smallestShare` of it, and leaves the others to the next, where they are drawn at their own scale.
 */
export function mapLevels(spenders: readonly MapPayee[], smallestShare: number): MapPayee[][] {
  if (spenders.length === 0) return [];
  const sum = totalMoneyOut(spenders);
  const cut = spenders.findIndex((payee, i) => i > 0 && moneyOutOf(payee) / sum < smallestShare);
  if (cut === -1) return [[...spenders]];
  return [spenders.slice(0, cut), ...mapLevels(spenders.slice(cut), smallestShare)];
}

/** Which map draws the Payee; the first when none does. */
export function levelOfPayee(
  levels: readonly (readonly MapPayee[])[],
  payeeId: string | undefined,
): number {
  return Math.max(
    0,
    levels.findIndex((level) => level.some(({ id }) => id === payeeId)),
  );
}
