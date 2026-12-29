/** What Debt and financing says beside its indicators of a rise in the Mortgages' rates. */
export interface MortgageRisk {
  /** The part of the Outstanding balance in SARON Tranches today; null when nothing is owed. */
  saron: { amount: number; share: number } | null;
  /** The Rate stress test, on the Mortgages page. */
  rateStressHref: string;
}
