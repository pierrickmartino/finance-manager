/**
 * What Financial health's Wealth accumulation draws: the bridge from opening to closing Net worth,
 * and the gross assets by side. Amounts are CHF minor units; every one is worked out in the service.
 */

/** What moves Net worth over a Period (GLOSSARY), in the Profit and loss's order. */
export const NET_WORTH_STEPS = [
  { id: 'netCashFlow', label: 'Net cash flow' },
  { id: 'fxEffect', label: 'FX effect' },
  { id: 'valuationEffect', label: 'Valuation effect' },
  { id: 'otherBalanceChanges', label: 'Other balance changes' },
] as const;

export type NetWorthStepId = (typeof NET_WORTH_STEPS)[number]['id'];

/** Net worth at the end of a day, and the Accounts then. */
export interface BridgeEnd {
  date: string;
  amount: number;
  href: string;
}

export interface BridgeStep {
  id: NetWorthStepId;
  label: string;
  amount: number;
  href: string;
}

/** Opening Net worth, plus every step, is closing Net worth. */
export interface NetWorthBridge {
  opening: BridgeEnd;
  /** All four, one that moved nothing at zero. */
  steps: readonly BridgeStep[];
  closing: BridgeEnd;
}

export interface GrossAssetsPart {
  id: 'liquidAssets' | 'locked' | 'realEstate';
  label: string;
  /** The Account balances Card's subtotal. */
  amount: number;
  /** Its part of the gross assets; null for every part when one is negative or they come to zero. */
  share: number | null;
  href: string;
}

/** What the household holds before Debt, by side of the Account balances Card. */
export interface GrossAssets {
  total: number;
  /** Those with something counted in them. */
  parts: readonly GrossAssetsPart[];
  /** What negative balances are netted in, in words; null when there is none. */
  nettedNote: string | null;
}
