'use server';

import { z } from 'zod';
import {
  isPeriodPreset,
  PINNABLE_SECTIONS,
  type CardPeriods,
  type PeriodPreset,
  type PresetPeriod,
} from '@/lib/analytics/period';
import { runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import { buildCritiquePrompt } from '@/server/services/analytics';
import { ValidationError } from '@/server/services/errors';

const preset = z.custom<PeriodPreset>(isPeriodPreset);

/** The page's Period and Card Periods as the page reads them: a preset each, nothing else. */
const critiquePromptPage = z.object({
  period: z.object({ kind: z.literal('preset'), preset }),
  cardPeriods: z.partialRecord(z.enum(PINNABLE_SECTIONS), preset),
});

/** What the Critique prompt is built over: Analytics' Period and Card Periods. */
export interface CritiquePromptPage {
  period: PresetPeriod;
  cardPeriods: CardPeriods;
}

/**
 * Builds the Critique prompt (GLOSSARY, ADR-0040) over the page's Period and Card Periods when the
 * reader opens its preview: the same Period and pins the page was read from, so the prompt and
 * the page can't disagree. Anything but a preset Period and preset pins on pinnable sections is
 * refused.
 */
export async function buildCritiquePromptAction(
  page: CritiquePromptPage,
): Promise<ActionResult<string>> {
  return runAction(async () => {
    const parsed = critiquePromptPage.safeParse(page);
    if (!parsed.success) {
      throw new ValidationError('The Period could not be read. Reload the page and try again.');
    }
    const { period, cardPeriods } = parsed.data;
    return buildCritiquePrompt(await getServiceContext(), period, cardPeriods);
  });
}
