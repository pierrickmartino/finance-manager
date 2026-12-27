import { describe, expect, it } from 'vitest';
import { axisTickLabel, valueAxisOf } from './value-axis';

describe('valueAxisOf', () => {
  it('rounds the top up to a round step and ticks evenly from zero', () => {
    const axis = valueAxisOf([1234_00, 870_00]);

    expect(axis).toEqual({ min: 0, max: 1500_00, ticks: [0, 500_00, 1000_00, 1500_00] });
  });

  it('reaches below zero when a side nets the wrong way, zero always a tick', () => {
    const axis = valueAxisOf([900_00, -150_00]);

    expect(axis.min).toBe(-500_00);
    expect(axis.max).toBe(1000_00);
    expect(axis.ticks).toContain(0);
    expect(axis.ticks).toEqual([-500_00, 0, 500_00, 1000_00]);
  });

  it('keeps a flat axis of one franc when there is nothing to show', () => {
    const axis = valueAxisOf([0, 0]);

    expect(axis).toEqual({ min: 0, max: 100, ticks: [0, 100] });
  });

  it('picks a 2-step when 5 would leave too few ticks', () => {
    expect(valueAxisOf([3800_00]).ticks).toEqual([0, 1000_00, 2000_00, 3000_00, 4000_00]);
    expect(valueAxisOf([7000_00]).ticks).toEqual([0, 2000_00, 4000_00, 6000_00, 8000_00]);
  });
});

describe('axisTickLabel', () => {
  it('writes thousands as k, with a decimal only where the tick needs one', () => {
    expect(axisTickLabel(100_000_00)).toBe('100k');
    expect(axisTickLabel(1000_00)).toBe('1k');
    expect(axisTickLabel(1500_00)).toBe('1.5k');
  });

  it('writes ticks under 1000 as whole francs', () => {
    expect(axisTickLabel(0)).toBe('0');
    expect(axisTickLabel(500_00)).toBe('500');
  });

  it('keeps the sign of a tick below zero', () => {
    expect(axisTickLabel(-20_000_00)).toBe('-20k');
    expect(axisTickLabel(-500_00)).toBe('-500');
  });
});
