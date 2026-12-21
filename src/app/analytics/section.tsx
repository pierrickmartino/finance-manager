import { Suspense, ViewTransition, type ReactNode } from 'react';
import { PLACEHOLDER_CLASS } from '@/components/surface';
import type { SectionTransactions } from '@/lib/analytics/section-transactions';
import { TitleRow } from '@/components/title-row';
import { leftOutForFx } from '@/lib/reporting/drill-summary';
import { SectionErrorBoundary } from './section-error-boundary';
import { sectionFrameClass, sectionHeading, type SectionFrame } from './section-frame';
import { SectionTitle, type SectionTitleLevel } from './section-title';

/** What a section's figures leave out for want of an FX rate: Transactions, or Accounts. */
export interface Unconverted {
  count: number;
  /** What is counted; Transactions unless said. */
  counted?: 'Transaction' | 'Account';
}

/** The note a section shows when its figures leave something out, as a Card does. */
export function UnconvertedNote({ count, counted = 'Transaction' }: Unconverted) {
  return <p className="text-sm text-warning">{leftOutForFx(count, counted)}</p>;
}

interface SectionCardProps {
  name: string;
  className?: string;
  /** Shown under the title when its count is above zero. */
  unconverted?: Unconverted;
  /** Drawn beside the title: a pinnable Card's Period mark and dropdown. */
  titleAside?: ReactNode;
  /** Its frame: a tile unless said (`ledger` for Profit and loss). */
  frame?: Exclude<SectionFrame, 'card'>;
  /** Its title's level: h2 unless said; h3 for a Card's, under its group's heading. */
  heading?: SectionTitleLevel;
  children: ReactNode;
}

/** A loaded section: its frame and title, then what its figures leave out, if anything. */
export function SectionCard({
  name,
  className = '',
  unconverted,
  titleAside,
  frame = 'tile',
  heading = 'h2',
  children,
}: SectionCardProps) {
  return (
    <section aria-label={name} className={`${sectionFrameClass(frame)} ${className}`}>
      <TitleRow aside={titleAside}>
        <SectionTitle level={heading}>{name}</SectionTitle>
      </TitleRow>
      {unconverted && unconverted.count > 0 && <UnconvertedNote {...unconverted} />}
      {children}
    </section>
  );
}

/** A section with nothing to show: why, in a quiet line. */
export function SectionEmpty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-sm text-muted">{children}</p>;
}

interface SectionPlaceholderProps {
  name: string;
  className?: string;
  frame: SectionFrame;
  /** Its title's level, as the loaded section's: its frame's unless said. */
  heading?: SectionTitleLevel;
  /** The quiet block's height: about the loaded section's figures', so nothing moves. */
  blockClassName?: string;
  /**
   * The title drawn as a quiet bar, its name kept for assistive technology: for a section whose
   * loaded title is its own headline (the spending insight's "Spending is easing."), so no word
   * is swapped for another under the reader.
   */
  isTitleQuiet?: boolean;
}

/** A section while its figures load: its title over a quiet block. */
export function SectionPlaceholder({
  name,
  className = '',
  frame,
  heading = sectionHeading(frame),
  blockClassName = 'h-48',
  isTitleQuiet = false,
}: SectionPlaceholderProps) {
  return (
    <section
      aria-label={name}
      aria-busy="true"
      className={`${sectionFrameClass(frame)} ${className}`}
    >
      {isTitleQuiet ? (
        <SectionTitle level={heading}>
          <span className="sr-only">{name}</span>
          <span aria-hidden className={`${PLACEHOLDER_CLASS} block h-5 w-48 max-w-full`} />
        </SectionTitle>
      ) : (
        <SectionTitle level={heading}>{name}</SectionTitle>
      )}
      <span className="sr-only">Loading</span>
      <div className={`${PLACEHOLDER_CLASS} ${blockClassName}`} />
    </section>
  );
}

interface StreamedSectionProps {
  name: string;
  /** The Transactions its figures are read from, which a failed section links to. */
  transactions: SectionTransactions;
  /** Grid placement, shared by the placeholder and the loaded card. */
  className?: string;
  /** Stands in while the figures load; by default the section's title over a quiet block. */
  placeholder?: ReactNode;
  /** The default placeholder's block height (`PLACEHOLDER_BLOCK_CLASS`, ./page-grid). */
  placeholderBlock?: string;
  /** The default placeholder's title as a quiet bar (`SectionPlaceholder`'s `isTitleQuiet`). */
  isPlaceholderTitleQuiet?: boolean;
  /**
   * How the loaded section is framed, so its placeholder and error boundary match: `card` for
   * one drawn as a Card (a `CardSection`), `ledger` for Profit and loss; a plain tile by default.
   */
  frame?: SectionFrame;
  /**
   * Its title's level, for the placeholder and error boundary: its frame's unless said (a Card
   * standing on its own, outside a group, titles itself h2).
   */
  heading?: SectionTitleLevel;
  /** An async component awaiting the section's figures, rendering a `SectionCard`. */
  children: ReactNode;
}

/**
 * One section of Analytics streamed in on its own: a placeholder until its figures arrive, and
 * its own error boundary, so one slow or failed section holds up nothing else: a failed one names
 * itself, tries again in place, and links to its Transactions meanwhile.
 */
export function StreamedSection({
  name,
  transactions,
  className,
  placeholder,
  frame = 'tile',
  heading,
  placeholderBlock,
  isPlaceholderTitleQuiet,
  children,
}: StreamedSectionProps) {
  return (
    <SectionErrorBoundary name={name} transactions={transactions} frame={frame} heading={heading}>
      <Suspense
        fallback={
          placeholder ?? (
            <SectionPlaceholder
              name={name}
              className={className}
              frame={frame}
              heading={heading}
              blockClassName={placeholderBlock}
              isTitleQuiet={isPlaceholderTitleQuiet}
            />
          )
        }
      >
        {/* Its figures fade in as they arrive; a new Period's figures replace them in place. */}
        <ViewTransition enter="section-reveal" default="none">
          {children}
        </ViewTransition>
      </Suspense>
    </SectionErrorBoundary>
  );
}
