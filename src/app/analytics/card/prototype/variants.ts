/*
 * PROTOTYPE, throwaway. The question: how should Spending by Category show each Category against
 * the Comparison period? Today's card and three others, switchable via `?variant=`, on the
 * existing /analytics route.
 */
export const SPENDING_VARIANTS = [
  { key: 'current', name: 'Delta column' },
  { key: 'A', name: 'Ring in ring' },
  { key: 'B', name: 'Bar and mark' },
  { key: 'C', name: 'What moved' },
] as const;
