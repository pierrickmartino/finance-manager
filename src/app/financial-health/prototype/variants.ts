// PROTOTYPE: throwaway. See README.md.
export const VARIANTS = [
  { key: 'today', name: 'As it is' },
  { key: 'A', name: 'Register' },
  { key: 'B', name: 'Findings' },
  { key: 'C', name: 'Two beams' },
] as const;

export type VariantKey = (typeof VARIANTS)[number]['key'];

/** The variant the URL asks for; always the real page in production. */
export function variantFrom(param: string | string[] | undefined): VariantKey {
  if (process.env.NODE_ENV === 'production') return 'today';
  return VARIANTS.find(({ key }) => key === param)?.key ?? 'today';
}
