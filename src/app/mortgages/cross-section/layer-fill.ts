/** The ramp's steps a section's Tranches take in turn: never a state, only one apart from the next. */
const TRANCHE_FILLS = ['bg-ramp-5', 'bg-ramp-4', 'bg-ramp-3', 'bg-ramp-2'] as const;

/** A layer's fill, in the drawing and beside its row: a Tranche's by its place, `rule-strong` for what is in none. */
export const layerFill = (order: number | null): string =>
  order === null ? 'bg-rule-strong' : TRANCHE_FILLS[order % TRANCHE_FILLS.length]!;
