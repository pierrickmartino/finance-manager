import { z } from 'zod';
import { normalizeWebsite } from '@/lib/website';

/** A website as typed: its bare host name, null when blank (undefined or omitted: none). */
export const websiteInput = z
  .string()
  .max(2048, 'Website is too long')
  .nullish()
  .transform((typed, issue) => {
    const website = normalizeWebsite(typed ?? '');
    if (website !== undefined) return website;
    issue.addIssue({ code: 'custom', message: 'Website must be a web address, like ubs.com' });
    return z.NEVER;
  });
