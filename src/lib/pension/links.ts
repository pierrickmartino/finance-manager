/** The Pension page's link: it lives beside the Accounts, with no navigation item of its own. */
export const PENSION_PATH = '/accounts/pension';

/** A Pension asset's own page, where its values are. */
export const pensionAssetPath = (id: string): string => `${PENSION_PATH}/assets/${id}`;

/** The figure beside Net worth (GLOSSARY), always named in full. */
export const NET_WORTH_INCLUDING_PENSION = 'Net worth including pension';
