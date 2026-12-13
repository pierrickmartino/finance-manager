/**
 * The chart's labels under its bars: an Interval's first word ("Dec", "Q1"), with the year
 * ("Dec ’25") on the first label shown and wherever the year turns, so a Period of more than a
 * year never reads "Dec … Dec". A year Interval ("2025") is its own label.
 */

/** "Dec 2025" → ["Dec", "2025"]; "2025" → ["2025", undefined]. */
function parts(label: string): [first: string, year: string | undefined] {
  const [first = label, year] = label.split(' ');
  return [first, year];
}

/** Each Interval's label, blank where `isLabelled` leaves it out. */
export function axisLabels(
  intervals: readonly { label: string }[],
  isLabelled: (index: number, count: number) => boolean,
): string[] {
  let lastYear: string | undefined;
  return intervals.map(({ label }, index) => {
    if (!isLabelled(index, intervals.length)) return '';
    const [first, year] = parts(label);
    if (year === undefined || year === lastYear) return first;
    lastYear = year;
    return `${first} ’${year.slice(-2)}`;
  });
}
