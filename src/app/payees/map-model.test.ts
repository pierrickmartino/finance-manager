import { describe, expect, test } from 'vitest';
import { levelOfPayee, mapLevels, payeesBySide, type MapPayee } from './map-model';

function payee(name: string, totalMinor: number | null): MapPayee {
  return { id: name, name, totalMinor, transactionCount: 1, intervals: [] };
}

const names = (payees: readonly MapPayee[]) => payees.map(({ name }) => name);

describe('payeesBySide', () => {
  test('parts money out, money in, a net of zero and nothing in the Period, largest first', () => {
    const sides = payeesBySide([
      payee('Coop', -300),
      payee('Employer', 9000),
      payee('Gone', null),
      payee('Migros', -500),
      payee('Refunded', 0),
      payee('State', 12000),
    ]);
    expect(names(sides.out)).toEqual(['Migros', 'Coop']);
    expect(names(sides.into)).toEqual(['State', 'Employer']);
    expect(names(sides.even)).toEqual(['Refunded']);
    expect(names(sides.idle)).toEqual(['Gone']);
  });
});

describe('mapLevels', () => {
  const large = Array.from({ length: 6 }, (_, i) => payee(`Large ${i}`, -100_000));
  const small = Array.from({ length: 5 }, (_, i) => payee(`Small ${i}`, -100));

  test('leaves the Payees too small to read to the next map', () => {
    expect(mapLevels([...large, ...small], 0.01).map(names)).toEqual([names(large), names(small)]);
  });

  test('keeps one map when every Payee is large enough', () => {
    expect(mapLevels(large, 0.01)).toHaveLength(1);
  });

  test('leaves even one Payee to the next map rather than draw it unreadably', () => {
    expect(mapLevels([...large, small[0]!], 0.01).map((level) => level.length)).toEqual([6, 1]);
  });

  test('goes on until every Payee is on a map', () => {
    const levels = mapLevels([payee('Rent', -10_000_000), payee('Phone', -10_000), ...small], 0.02);
    expect(levels.map(names)).toEqual([['Rent'], ['Phone'], names(small)]);
  });

  test('has no map without money out', () => {
    expect(mapLevels([], 0.01)).toEqual([]);
  });
});

describe('levelOfPayee', () => {
  const levels = [[payee('Coop', -300)], [payee('Kiosk', -2)]];

  test('finds the map a Payee is drawn on', () => {
    expect(levelOfPayee(levels, 'Kiosk')).toBe(1);
  });

  test('is the first map for a Payee drawn on none', () => {
    expect(levelOfPayee(levels, 'Employer')).toBe(0);
    expect(levelOfPayee(levels, undefined)).toBe(0);
  });
});
