/**
 * What a loan's balance owes, as a figure labelled so says it: positive (docs/design-system.md,
 * Figures). A balance is held below zero while something is owed.
 */
export const owedOf = (balanceMinor: number): number => (balanceMinor === 0 ? 0 : -balanceMinor);
