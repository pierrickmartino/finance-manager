import { describe, expect, it } from 'vitest';
import type { PreviewEntry } from '@/server/services/imports';
import { linkSameDateMatches, readManualMatchDecisions } from './manual-match-decisions';

type Row = Parameters<typeof linkSameDateMatches>[0][number];

/** A row with Manual matches given as `[id, typed date]`, nearest date first. */
function row(fingerprint: string, bookingDate: string, matches: [string, string][]): Row {
  return {
    fingerprint,
    bookingDate,
    manualMatches: matches.map(([id, typedDate]) => ({
      id,
      bookingDate: typedDate,
    })) as PreviewEntry['manualMatches'],
  };
}

describe('linkSameDateMatches', () => {
  it('links a row to the Manual transaction typed for its date, and no other row', () => {
    const rows = [
      row('salary', '2025-10-01', [['m-salary', '2025-10-01']]),
      row('rent', '2025-10-12', [['m-rent', '2025-10-13']]),
      row('fee', '2025-11-03', []),
    ];

    expect(linkSameDateMatches(rows, {})).toEqual({ salary: 'link:m-salary' });
  });

  it('gives a Manual transaction two rows compete for to the first one only', () => {
    const rows = [
      row('coffee-1', '2025-10-12', [['m-coffee', '2025-10-12']]),
      row('coffee-2', '2025-10-12', [['m-coffee', '2025-10-12']]),
    ];

    expect(linkSameDateMatches(rows, {})).toEqual({ 'coffee-1': 'link:m-coffee' });
  });

  it('gives each of two rows its own Manual transaction when both match both', () => {
    const matches: [string, string][] = [
      ['m-1', '2025-10-12'],
      ['m-2', '2025-10-12'],
    ];
    const rows = [row('coffee-1', '2025-10-12', matches), row('coffee-2', '2025-10-12', matches)];

    expect(linkSameDateMatches(rows, {})).toEqual({
      'coffee-1': 'link:m-1',
      'coffee-2': 'link:m-2',
    });
  });

  it('leaves the choices already made alone, and what they link', () => {
    const rows = [
      row('coffee-1', '2025-10-12', [['m-1', '2025-10-12']]),
      row('coffee-2', '2025-10-12', [['m-1', '2025-10-12']]),
      row('salary', '2025-10-01', [['m-salary', '2025-10-01']]),
    ];

    expect(linkSameDateMatches(rows, { 'coffee-2': 'link:m-1', salary: 'skip' })).toEqual({});
  });
});

describe('readManualMatchDecisions', () => {
  it('reads Link, Add as new and Skip by Fingerprint', () => {
    const form = new FormData();
    form.set('manualMatch:ref:1', 'link:m-1');
    form.set('manualMatch:ref:2', 'add');
    form.set('manualMatch:ref:3', 'skip');

    expect(readManualMatchDecisions(form)).toEqual({
      'ref:1': { link: 'm-1' },
      'ref:2': 'add',
      'ref:3': 'skip',
    });
  });

  it('leaves out unknown choices, files and the other fields of the form', () => {
    const form = new FormData();
    form.set('manualMatch:ref:1', 'keep');
    form.set('manualMatch:ref:2', '');
    form.set('manualMatch:ref:3', new File(['link:m-1'], 'add'));
    form.set('nearDuplicate:ref:4', 'skip');

    expect(readManualMatchDecisions(form)).toEqual({});
  });
});
