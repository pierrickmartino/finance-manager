/**
 * How an unrounded figure is compared with its threshold. The difference of two shares carries an
 * error of the numbers' own (0.3 − 0.27 is 0.0299…97), far smaller than what one centime moves:
 * within it, a figure is at its threshold.
 */
const FLOAT_ERROR = 1e-12;

export const isAbove = (value: number, threshold: number): boolean =>
  value - threshold > FLOAT_ERROR;

export const isBelow = (value: number, threshold: number): boolean => isAbove(threshold, value);

export const isAtLeast = (value: number, threshold: number): boolean => !isBelow(value, threshold);
