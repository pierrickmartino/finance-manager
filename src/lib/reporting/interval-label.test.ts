import { describe, expect, it } from 'vitest';
import { intervalLabel, isRunningInterval } from './interval-label';

describe('intervalLabel', () => {
  it('says a complete Interval as is', () => {
    expect(intervalLabel({ label: 'Mar 2026', isPartial: false })).toBe('Mar 2026');
  });

  it('says "to date" for the running Interval, a day or a longer one', () => {
    expect(intervalLabel({ label: 'Nov 2026', isPartial: true })).toBe('Nov 2026 to date');
    expect(intervalLabel({ label: '28 Nov 2026', isPartial: true })).toBe('28 Nov 2026 to date');
  });

  it('says "(partial)" for an Interval cut short at the Period\'s start', () => {
    expect(intervalLabel({ label: 'Q1 2026', isPartial: true, isCutShort: true })).toBe(
      'Q1 2026 (partial)',
    );
  });

  it('reads an Interval that says whether it is running the same way as a header', () => {
    expect(intervalLabel({ label: 'Q1 2026', isPartial: true, isRunning: false })).toBe(
      'Q1 2026 (partial)',
    );
    expect(intervalLabel({ label: 'Nov 2026', isPartial: true, isRunning: true })).toBe(
      'Nov 2026 to date',
    );
  });
});

describe('isRunningInterval', () => {
  it("is a partial Interval not cut short at the Period's start", () => {
    expect(isRunningInterval({ isPartial: true })).toBe(true);
    expect(isRunningInterval({ isPartial: true, isCutShort: true })).toBe(false);
    expect(isRunningInterval({ isPartial: false })).toBe(false);
  });
});
