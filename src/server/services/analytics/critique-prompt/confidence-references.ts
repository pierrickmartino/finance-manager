/**
 * The Data confidence reasons about the household's data that the Critique prompt's Financial health
 * gives in more than one place (ADR-0040). Each is told once, under a number, and cited by it: an Account out of date casts
 * doubt on most figures, and repeating its sentence under each buried the figures.
 */

/** The number each shared reason is cited by ("DC-1"), by its words, in the order first given. */
export type ConfidenceReferences = ReadonlyMap<string, string>;

export const NO_REFERENCES: ConfidenceReferences = new Map();

/** The references for the reasons given in at least two of `places`, each place's reasons in words. */
export function sharedReferences(places: readonly (readonly string[])[]): ConfidenceReferences {
  const given = places.flatMap((texts) => [...new Set(texts)]);
  const counts = new Map<string, number>();
  for (const text of given) counts.set(text, (counts.get(text) ?? 0) + 1);
  const shared = [...counts].filter(([, count]) => count > 1);
  return new Map(shared.map(([text], index) => [text, `DC-${index + 1}`]));
}

/**
 * One place's reasons: the shared ones as citations ("DC-1 ×2", "DC-3"), the others in full. One
 * alike for several Accounts is given once with its count: they are not told apart by name.
 */
export function citeReasons(
  texts: readonly string[],
  references: ConfidenceReferences,
): { cited: string[]; inFull: string[] } {
  const reasons = [...new Set(texts)].map((text) => ({
    text,
    reference: references.get(text),
    count: texts.filter((other) => other === text).length,
  }));
  return {
    cited: reasons.flatMap(({ reference, count }) =>
      reference ? [count === 1 ? reference : `${reference} ×${count}`] : [],
    ),
    inFull: reasons.flatMap(({ text, reference, count }) =>
      reference ? [] : [count === 1 ? text : `${text} (${count} times)`],
    ),
  };
}

/** The list the citations point to; nothing when no reason is shared. */
export function referencesBlock(references: ConfidenceReferences): string[] {
  if (references.size === 0) return [];
  return [
    [
      '### Data confidence references',
      '',
      'Reasons that apply in several places are listed once here and cited by number. "Partial (DC-1 ×2)" means Partial because of DC-1, which applies to two separate holdings, such as two Accounts.',
      '',
      ...[...references].map(([text, reference]) => `- ${reference}: ${text}`),
    ].join('\n'),
  ];
}
