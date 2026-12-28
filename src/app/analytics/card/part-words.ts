/** How the parts of a breakdown are named and their shares written. */

/** A share in whole percents, a sliver never read as nothing: "94%", "<1%". */
export function percent(share: number): string {
  const value = share * 100;
  return value > 0 && value < 1 ? '<1%' : `${Math.round(value)}%`;
}

/** A part's own name: the last step of "Group › Category". */
export function ownName(label: string): string {
  return label.split(' › ').at(-1) ?? label;
}
