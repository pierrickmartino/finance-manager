/** The Pension page's link: it lives beside the Accounts, with no navigation item of its own. */
export const PENSION_PATH = '/accounts/pension';

/** A Pension asset's own page, where its values are. */
export const pensionAssetPath = (id: string): string => `${PENSION_PATH}/assets/${id}`;

/** A Life policy's own page, where its surrender values are. */
export const lifePolicyPath = (id: string): string => `${PENSION_PATH}/life-policies/${id}`;
