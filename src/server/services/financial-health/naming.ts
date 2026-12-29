import { plural } from '@/lib/reporting/drill-summary';

/**
 * How Financial health's texts call what the household named: by its name on the page, and by its
 * kind alone in the Critique prompt, which names nothing (ADR-0040). Every text holding such a name
 * is written through it.
 */

export type NamedKind = 'Account' | 'Mortgage' | 'Real Estate' | 'Life policy' | 'Pension asset';

export interface Naming {
  /** One of them, opening a sentence: "Everyday", or "An Account". */
  one: (kind: NamedKind, name: string) => string;
  /** Several of them within a sentence: "Flat, Chalet", or "2 Mortgages". */
  several: (kind: 'Account' | 'Mortgage', names: readonly string[]) => string;
}

export const BY_NAME: Naming = {
  one: (_kind, name) => name,
  several: (_kind, names) => names.join(', '),
};

export const BY_KIND: Naming = {
  one: (kind) => `${kind === 'Account' ? 'An' : 'A'} ${kind}`,
  several: (kind, names) => plural(names.length, kind),
};
