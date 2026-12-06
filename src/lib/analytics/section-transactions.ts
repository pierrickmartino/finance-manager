import { searchValues, transactionsHref } from '@/lib/transactions/links';
import { sectionPeriodInSentence } from './period';

/**
 * Where a section of Analytics that failed to load sends you meanwhile: the Transactions its
 * figures are read from, in the list, and that link's words.
 */
export interface SectionTransactions {
  href: string;
  label: string;
}

/** The first and last day a section reads. */
interface ReadDays {
  from: string;
  to: string;
}

/**
 * The Transactions over the days a section reads: "in this Period" while it follows the page, or
 * its pinned Card Period by name (`periodName`, GLOSSARY: Card Period).
 */
export function periodTransactions(
  { from, to }: ReadDays,
  periodName: string | null = null,
): SectionTransactions {
  return {
    href: transactionsHref(searchValues({ from, to })),
    label: `Transactions ${sectionPeriodInSentence(periodName)}`,
  };
}

/** Every Transaction: for a section that reads the latest, whatever the Period. */
export const ALL_TRANSACTIONS: SectionTransactions = {
  href: transactionsHref(searchValues({})),
  label: 'All Transactions',
};
