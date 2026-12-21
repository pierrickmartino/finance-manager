/*
 * Pension asset types and their labels. No schema library here: client components import these,
 * so they must not pull zod into the browser bundle.
 */

export const PENSION_ASSET_TYPES = ['pension_fund', 'vested_benefits'] as const;
export type PensionAssetType = (typeof PENSION_ASSET_TYPES)[number];

export const PENSION_ASSET_TYPE_LABELS: Record<PensionAssetType, string> = {
  pension_fund: 'Pension fund',
  vested_benefits: 'Vested benefits',
};
