/**
 * The household's Equity (GLOSSARY): every Real Estate's together, so a Mortgage naming none is
 * left out. Null when one's is unknown, as a Mortgage secured on it has no FX rate.
 */
export function totalEquity(realEstate: readonly { equityMinor: number | null }[]): number | null {
  return realEstate.reduce<number | null>(
    (total, { equityMinor }) =>
      total === null || equityMinor === null ? null : total + equityMinor,
    0,
  );
}
