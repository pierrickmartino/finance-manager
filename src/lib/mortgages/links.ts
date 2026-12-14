/** Where the Mortgages pages live. */
export const MORTGAGES_PATH = '/mortgages';

/** A Mortgage page's link. */
export const mortgageHref = (id: string): `${typeof MORTGAGES_PATH}/${string}` =>
  `${MORTGAGES_PATH}/${id}`;
