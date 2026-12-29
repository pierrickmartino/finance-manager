/** Where the Mortgages pages live. */
export const MORTGAGES_PATH = '/mortgages';

/** The Rate stress test, on the Mortgages page. */
export const RATE_STRESS_HREF = `${MORTGAGES_PATH}#rate-stress`;

/** A Mortgage page's link. */
export const mortgagePath = (id: string): `${typeof MORTGAGES_PATH}/${string}` =>
  `${MORTGAGES_PATH}/${id}`;
