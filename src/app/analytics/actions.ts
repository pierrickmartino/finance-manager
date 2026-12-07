'use server';

import { cardPeriodsFromParams, periodFromParams } from '@/lib/analytics/period';
import { runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import { buildCritiquePrompt } from '@/server/services/analytics';

/** Longer than any Period and every pin together; anything past it is not the page's URL. */
const MAX_SEARCH_LENGTH = 1_000;

/**
 * Builds the Critique prompt (GLOSSARY, ADR-0040) over the page's Period and Card Periods, sent as
 * its URL's search (`period=…&profit-and-loss=…`), when the reader opens its preview: the same
 * parameters the page was read from, so the prompt and the page can't disagree. They are read as
 * the page reads them, so anything unknown is dropped.
 */
export async function buildCritiquePromptAction(search: string): Promise<ActionResult<string>> {
  return runAction(async () => {
    const params =
      typeof search === 'string' && search.length <= MAX_SEARCH_LENGTH
        ? Object.fromEntries(new URLSearchParams(search))
        : {};
    return buildCritiquePrompt(
      await getServiceContext(),
      periodFromParams(params),
      cardPeriodsFromParams(params),
    );
  });
}
