import { periodDates } from '@/lib/analytics/period';
import type { AnalyticsView } from '..';
import type { ServiceContext } from '../../context';
import type { DateSpan } from '../../reporting/periods';
import { capitalMovements } from '../capital-movements';
import { comparisonPeriod } from '../comparison-period';
import { incomeByCategory } from '../income-by-category';
import { comparesFlows, flowsComparisonNote, type ComparisonWindow } from '../key-figure-change';
import { readingOf, type AnalyticsReading } from '../reading';
import { spendingByCategory } from '../spending-by-category';
import { chf } from './format';

/**
 * What the Critique prompt compares its breakdowns with: Income by Category, Spending by Category
 * and Capital movements read again over their Comparison period (GLOSSARY), a pinned Card's own.
 * The page shows no such figures, so these are the prompt's own reads, by the Cards' services.
 */

/** A Card over its Comparison period, or why it is not compared (ADR-0032). */
export type Earlier<Card> = { period: DateSpan; card: Card } | { note: string };

/** Each compared section's promise, by name. */
export interface EarlierSections {
  incomeByCategory: Promise<Earlier<Awaited<ReturnType<typeof incomeByCategory>>>>;
  spendingByCategory: Promise<Earlier<Awaited<ReturnType<typeof spendingByCategory>>>>;
  capitalMovements: Promise<Earlier<Awaited<ReturnType<typeof capitalMovements>>>>;
}

/** The reading of a Comparison period, split at the grain of the reading it is compared with. */
function earlierReading(reading: AnalyticsReading, { from, to }: DateSpan): AnalyticsReading {
  return { ...readingOf({ kind: 'custom', from }, to, null, reading.grain), page: reading.page };
}

async function loadOne<Card>(
  ctx: ServiceContext,
  { dataStart }: AnalyticsView,
  reading: AnalyticsReading,
  load: (ctx: ServiceContext, reading: AnalyticsReading) => Promise<Card>,
): Promise<Earlier<Card>> {
  const period = comparisonPeriod(reading.period, reading);
  const window: ComparisonWindow = {
    reading,
    period,
    dataStart: dataStart.accountData,
    flowsStart: dataStart.firstTransaction,
  };
  if (!comparesFlows(window)) return { note: flowsComparisonNote(window) ?? 'Not compared' };
  return { period, card: await load(ctx, earlierReading(reading, period)) };
}

/** Starts every compared section over its Comparison period; the promises are not awaited here. */
export function loadEarlier(ctx: ServiceContext, view: AnalyticsView): EarlierSections {
  const readingOfCard = (section: Parameters<AnalyticsView['readingFor']>[0]) =>
    view.readingFor(section).reading;
  return {
    incomeByCategory: loadOne(ctx, view, readingOfCard('income-by-category'), incomeByCategory),
    spendingByCategory: loadOne(
      ctx,
      view,
      readingOfCard('spending-by-category'),
      spendingByCategory,
    ),
    capitalMovements: loadOne(ctx, view, readingOfCard('capital-movements'), capitalMovements),
  };
}

/** The earlier Card, or null when it is not compared. */
export const earlierCard = <Card>(earlier: Earlier<Card>): Card | null =>
  'card' in earlier ? earlier.card : null;

/** What a section says it is compared with, or why it is not. */
export function comparisonLine(earlier: Earlier<unknown>): string {
  return 'note' in earlier
    ? `${earlier.note}.`
    : `Comparison period: ${periodDates(earlier.period)}. The amount after "vs" is the same figure over it.`;
}

/** An earlier amount after its current one: ", vs CHF 1'000"; nothing when not compared. */
export const versus = (minor: number | null): string =>
  minor === null ? '' : `, vs ${chf(minor)}`;
