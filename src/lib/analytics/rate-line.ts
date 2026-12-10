import { daysBetween } from '@/lib/dates';
import type { EurFxRateCard, RatePoint } from './cards';

/**
 * The EUR FX rate Card's line (GLOSSARY: EUR FX rate Card) in a 100 × 100 box (x across from the
 * left, y down from the top): each point on a date axis from the Period's first day to today, so
 * a weekend or a holiday keeps its true width, and scaled to the rates' own low and high, as a
 * rate never nears zero.
 */

/** A point of the line, where it sits in the box. */
export interface RateSpot extends RatePoint {
  x: number;
  y: number;
}

/** How far in from the box's top and bottom the highest and lowest rates sit, in percent. */
const INSET = 8;

/** Where an unchanged rate sits: across the middle. */
const MIDDLE = 50;

/**
 * The line's spots: from the Period's first day at the rate in effect then when that rate is an
 * earlier day's (so the line starts with the Period), then a spot per publication day.
 */
export function rateLineSpots(
  card: Pick<EurFxRateCard, 'from' | 'to' | 'start' | 'points'>,
): RateSpot[] {
  const { from, to, start, points } = card;
  const lead = start && start.date < from ? [{ date: from, rate: start.rate }] : [];
  const line = [...lead, ...points];
  const span = daysBetween(from, to);
  const values = line.map((point) => Number(point.rate));
  const low = Math.min(...values);
  const high = Math.max(...values);
  const x = (date: string) => (span > 0 ? (daysBetween(from, date) / span) * 100 : MIDDLE);
  const y = (value: number) =>
    high > low ? INSET + ((high - value) / (high - low)) * (100 - 2 * INSET) : MIDDLE;
  return line.map((point, i) => ({ ...point, x: x(point.date), y: y(values[i]!) }));
}
