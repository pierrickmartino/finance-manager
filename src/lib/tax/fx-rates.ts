/** The two Tax FX rates of a Currency (GLOSSARY): each is entered, and falls back, on its own. */
export type TaxFxRateKind = 'average' | 'yearEnd';

/** What each is called, within a sentence. Shared by the server and the browser. */
export const TAX_FX_RATE_NAMES: Record<TaxFxRateKind, string> = {
  average: 'average rate',
  yearEnd: '31 December rate',
};
