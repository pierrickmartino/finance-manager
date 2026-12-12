import { EUR_FX_RATE_SUBTITLE, type RatePoint } from '@/lib/analytics/cards';
import { dayInWords } from '@/lib/analytics/period';
import type { AnalyticsView } from '..';
import { EUR_FX_RATE } from '../eur-fx-rate';
import { rate, readingInWords, signedPercent } from './format';

/**
 * The Critique prompt's EUR FX rate (GLOSSARY: EUR FX rate Card): the Card's Period, its start
 * rate and end rate, each with the day it was published, and the change between them, as the
 * Card states them. Pinned, the Card is read over its Card Period and labelled so. With no rate in
 * effect in its Period, it says so rather than leave the Card out. Figures only: no daily points.
 */

const rateLine = (label: string, point: RatePoint): string =>
  `- ${label}: ${rate(point.rate)}, the rate of ${dayInWords(point.date, true)}.`;

export async function eurFxRateSection({ sections }: AnalyticsView): Promise<string> {
  const { reading, isPinned, start, end, change } = await sections.eurFxRate;
  const over = isPinned ? 'Card Period' : 'Period';
  const periodLine = isPinned
    ? `${over}: ${readingInWords(reading)}, pinned instead of the page's Period.`
    : `${over}: ${readingInWords(reading)}.`;
  const figures =
    start && end && change !== null
      ? [rateLine('Start', start), rateLine('End', end), `- Change: ${signedPercent(change)}.`]
      : [`No FX rate for the ${over}.`];
  return [
    `## ${EUR_FX_RATE}`,
    '',
    periodLine,
    `${EUR_FX_RATE_SUBTITLE}, as the European Central Bank publishes it.`,
    '',
    ...figures,
  ].join('\n');
}
