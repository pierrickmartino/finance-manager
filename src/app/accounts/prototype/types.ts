/** PROTOTYPE: throwaway, see README.md. What the variants draw. */

export type Part = 'liquid' | 'locked' | 'realEstate' | 'loans' | 'cards';

/** One line Net worth sums: an Account, a Real Estate or a Life policy. */
export interface Line {
  id: string;
  name: string;
  /** Its Bank, or "Real Estate" / "Life policies". */
  group: string;
  logoUrl: string | null;
  kind: string;
  part: Part;
  currency: string;
  iban: string | null;
  href: string;
  hasMismatch: boolean;
  /** Its value at each of `dates`, in its own Currency; null while it was not open. */
  native: (number | null)[];
  /** The same in CHF; null while not open, or with no FX rate. */
  chf: (number | null)[];
}

export interface PrototypeData {
  /** What the lines sum to: Net worth, or the total of the kind the page is narrowed to. */
  label: string;
  /** Month ends, oldest first, then the page's date. */
  dates: string[];
  lines: Line[];
}

export const last = (data: PrototypeData): number => data.dates.length - 1;

export const chfAt = (line: Line, index: number): number => line.chf[index] ?? 0;

export const sumAt = (lines: readonly Line[], index: number): number =>
  lines.reduce((sum, line) => sum + chfAt(line, index), 0);

/** Whether a line holds money that has no FX rate, so a total leaves it out. */
export const isLeftOut = (line: Line, index: number): boolean =>
  line.native[index] != null && line.chf[index] === null;

/** Its groups in the order listed. */
export function groupLines<K extends string>(
  lines: readonly Line[],
  keyOf: (line: Line) => K,
): { key: K; lines: Line[] }[] {
  const keys = [...new Set(lines.map(keyOf))];
  return keys.map((key) => ({ key, lines: lines.filter((line) => keyOf(line) === key) }));
}
