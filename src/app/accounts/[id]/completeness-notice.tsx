import { InnerLink } from '@/components/inner-link';
import { WARNING_NOTICE_CLASS, TEXT_LINK_CLASS } from '@/components/surface';
import { manageSectionHref } from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import { STALE_AFTER_DAYS, type CompletenessEntry } from '@/server/services/completeness';

interface CompletenessNoticeProps {
  accountId: string;
  /** The Account's Completeness check; none when it is not checked (archived, manual-only). */
  entry: CompletenessEntry | undefined;
  fmt: Formatter;
}

/**
 * Why the Account fails the Completeness check on its own page (GLOSSARY: Completeness check):
 * Stale, no Import yet, or Gaps, with the way to its Import form. A mismatch has its own notice
 * (`SnapshotMismatches`), so it is left out here. Nothing when the Account passes.
 */
export function CompletenessNotice({ accountId, entry, fmt }: CompletenessNoticeProps) {
  const sentences = entry ? problemSentences(entry, fmt) : [];
  if (sentences.length === 0) return null;
  return (
    <p role="status" className={WARNING_NOTICE_CLASS}>
      {sentences.join(' ')}{' '}
      <InnerLink
        href={manageSectionHref(accountId, 'import-file')}
        className={`font-medium ${TEXT_LINK_CLASS}`}
      >
        Import a file
      </InnerLink>
    </p>
  );
}

/** The check's problems in words, worst first, its Gaps in one sentence. */
function problemSentences(entry: CompletenessEntry, fmt: Formatter): string[] {
  const gaps = entry.problems.filter((problem) => problem.kind === 'gap').length;
  const sentences: string[] = [];
  if (gaps > 0) {
    sentences.push(
      `${gaps === 1 ? 'A Gap' : `${gaps} Gaps`}: some days between its Imports no Import covers.`,
    );
  }
  if (entry.problems.some((problem) => problem.kind === 'stale')) {
    sentences.push(
      entry.dataEnd
        ? `This Account is Stale: its data ends ${fmt.date(entry.dataEnd)}, more than ${STALE_AFTER_DAYS} days ago.`
        : 'This Account is Stale: its Imports cover no day yet.',
    );
  }
  if (entry.problems.some((problem) => problem.kind === 'never_imported')) {
    sentences.push('This Account has no Import yet.');
  }
  return sentences;
}
