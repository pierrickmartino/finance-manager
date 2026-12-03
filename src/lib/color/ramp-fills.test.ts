import { describe, expect, it } from 'vitest';
import { cssGradient, type RampFill } from './ramp-fills';

describe('cssGradient', () => {
  it('writes each stop as its token mixed to its alpha, at its place along the gradient', () => {
    const fill: RampFill = {
      direction: 'down',
      stops: [
        { token: 'ramp-1', alpha: 0.45, at: 0 },
        { token: 'ramp-5', alpha: 0.08, at: 1 },
      ],
    };

    expect(cssGradient(fill)).toBe(
      'linear-gradient(to bottom, ' +
        'color-mix(in srgb, var(--color-ramp-1) 45%, transparent) 0%, ' +
        'color-mix(in srgb, var(--color-ramp-5) 8%, transparent) 100%)',
    );
  });

  it.each([
    ['down', 'to bottom'],
    ['up', 'to top'],
    ['down-right', 'to bottom right'],
  ] as const)('runs a %s fill %s', (direction, css) => {
    const fill: RampFill = { direction, stops: [{ token: 'ramp-3', alpha: 1, at: 0.5 }] };

    expect(cssGradient(fill)).toBe(
      `linear-gradient(${css}, color-mix(in srgb, var(--color-ramp-3) 100%, transparent) 50%)`,
    );
  });
});
