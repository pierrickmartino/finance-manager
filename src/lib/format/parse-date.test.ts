import { describe, expect, test } from 'vitest';
import { parseDate } from './parse-date';

describe('parseDate', () => {
  test.each([
    ['14.11.2025', 'dd.mm.yyyy', '2025-11-14'],
    ['14/11/2025', 'dd/mm/yyyy', '2025-11-14'],
    ['11/14/2025', 'mm/dd/yyyy', '2025-11-14'],
    ['2025-11-14', 'yyyy-mm-dd', '2025-11-14'],
  ] as const)('reads %j in %s', (text, format, iso) => {
    expect(parseDate(text, format)).toBe(iso);
  });

  test('takes a day and a month of one digit, and any of . / - as separator', () => {
    expect(parseDate('4.1.2026', 'dd.mm.yyyy')).toBe('2026-01-04');
    expect(parseDate('4/1/2026', 'dd.mm.yyyy')).toBe('2026-01-04');
    expect(parseDate(' 04-01-2026 ', 'dd.mm.yyyy')).toBe('2026-01-04');
  });

  test('also reads an ISO date, whatever the format', () => {
    expect(parseDate('2026-01-04', 'dd.mm.yyyy')).toBe('2026-01-04');
  });

  test.each([['31.02.2026'], ['14.13.2025'], ['14.11.25'], ['yesterday'], ['']])(
    'reads no date from %j',
    (text) => {
      expect(parseDate(text, 'dd.mm.yyyy')).toBeNull();
    },
  );
});
