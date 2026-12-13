import { describe, expect, test } from 'vitest';
import { axisLabels } from './axis-labels';

const months = (labels: string[]) => labels.map((label) => ({ label }));

describe('axisLabels', () => {
  test('gives the first label its year, then a label its year only where the year turns', () => {
    const labels = months(['Nov 2025', 'Dec 2025', 'Jan 2026', 'Feb 2026']);
    expect(axisLabels(labels, () => true)).toEqual(['Nov ’25', 'Dec', 'Jan ’26', 'Feb']);
  });

  test('leaves the skipped Intervals blank and dates the first one shown', () => {
    const labels = months(['Dec 2024', 'Q1 2025', 'Q2 2025', 'Q3 2025', 'Q4 2025', 'Q1 2026']);
    const everyOther = (index: number) => index % 2 === 1;
    expect(axisLabels(labels, everyOther)).toEqual(['', 'Q1 ’25', '', 'Q3', '', 'Q1 ’26']);
  });

  test('keeps a year Interval as it is', () => {
    expect(axisLabels(months(['2024', '2025']), () => true)).toEqual(['2024', '2025']);
  });
});
