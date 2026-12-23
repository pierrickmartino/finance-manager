'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useFormatter } from '@/components/formatter-provider';
import { BADGE_CLASS } from '@/components/surface';
import {
  FIRST_RANK_LOAN_TO_VALUE,
  LOAN_TO_VALUE_TONE_CLASS,
  loanToValueTone,
  MAX_LOAN_TO_VALUE,
} from '@/lib/mortgages/loan-to-value';
import { wholeChf } from '@/lib/real-estate/format';
import { layerFill } from './layer-fill';
import { SectionDetail } from './section-detail';
import type { Section } from './sections';

const MARKS = [
  { share: FIRST_RANK_LOAN_TO_VALUE, label: '⅔' },
  { share: MAX_LOAN_TO_VALUE, label: '80%' },
] as const;

/** How many times wider than the others the open section is. */
const OPEN_GROW = 7;

const percent = (share: number): string => `${share * 100}%`;

interface SectionColumnProps {
  section: Section;
  date: string;
  state: 'idle' | 'open' | 'aside';
  /** The layer pointed at, in the drawing or in the detail. */
  pointedId: string | null;
  onPoint: (id: string | null) => void;
  onToggle: () => void;
}

/** One section: its drawing, a button that opens it, and beside it, once open, its detail. */
export function SectionColumn(props: SectionColumnProps) {
  const { section, date, state, pointedId, onPoint, onToggle } = props;
  const isOpen = state === 'open';
  return (
    <motion.div
      initial={false}
      animate={{ flexGrow: isOpen ? OPEN_GROW : 1, opacity: state === 'aside' ? 0.6 : 1 }}
      style={{ flexBasis: 0 }}
      className={`relative min-w-16 gap-4 ${state === 'aside' ? 'hidden sm:flex' : 'flex'}`}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-label={section.name}
        aria-describedby={`${section.id}-figures`}
        title={section.name}
        onClick={onToggle}
        className="group flex min-w-14 flex-1 flex-col justify-end text-left focus-visible:-outline-offset-2"
      >
        <SectionLabel section={section} isOpen={isOpen} />
        <Drawing
          section={section}
          pointedId={isOpen ? pointedId : null}
          onPoint={isOpen ? onPoint : undefined}
        />
      </button>
      <AnimatePresence initial={false} mode="popLayout">
        {isOpen && (
          <motion.section
            key="detail"
            aria-label={section.name}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            className="flex min-w-0 flex-[5] flex-col gap-5 overflow-y-auto py-4 sm:flex-[3]"
          >
            <SectionDetail section={section} date={date} pointedId={pointedId} onPoint={onPoint} />
          </motion.section>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** Its name and Loan-to-value over the drawing; assistive technology hears its amounts too. */
function SectionLabel({ section, isOpen }: { section: Section; isOpen: boolean }) {
  const fmt = useFormatter();
  const { name, isSold, valueMinor, owedMinor, loanToValue } = section;
  const loanToValueText = loanToValue === null ? '—' : fmt.percent(loanToValue);
  return (
    <span className="flex h-16 shrink-0 flex-col justify-end pb-2 text-sm">
      {!isOpen && <span className="truncate font-medium">{name}</span>}
      <span aria-hidden className="truncate tabular-nums">
        <span className={LOAN_TO_VALUE_TONE_CLASS[loanToValueTone(loanToValue)]}>
          {loanToValueText}
        </span>
        {isSold && <span className={`${BADGE_CLASS.neutral} ml-2`}>Sold</span>}
      </span>
      <span id={`${section.id}-figures`} hidden>
        {[
          isSold && 'Sold',
          valueMinor !== null && `Value ${wholeChf(valueMinor, fmt)}`,
          `Outstanding balance ${owedMinor === null ? 'unknown' : wholeChf(owedMinor, fmt)}`,
          loanToValue !== null && `Loan-to-value ${loanToValueText}`,
        ]
          .filter(Boolean)
          .join(', ')}
      </span>
    </span>
  );
}

interface DrawingProps {
  section: Section;
  pointedId: string | null;
  onPoint: ((id: string | null) => void) | undefined;
}

function Drawing({ section, pointedId, onPoint }: DrawingProps) {
  const { height, valueHeight, layers } = section;
  return (
    <span
      aria-hidden
      className="relative flex w-full flex-col justify-end overflow-hidden rounded-t-md border border-b-0 border-rule-strong bg-surface transition-colors group-hover:border-accent"
      style={{ height: `calc((100% - 4rem) * ${height})` }}
    >
      {layers.map(({ id, order, share }) => (
        <span
          key={id}
          onMouseEnter={() => onPoint?.(id)}
          onMouseLeave={() => onPoint?.(null)}
          className={`shrink-0 border-t border-paper transition-opacity ${layerFill(order)} ${
            pointedId !== null && pointedId !== id ? 'opacity-35' : ''
          }`}
          style={{ height: percent(share) }}
        />
      ))}
      {valueHeight > 0 &&
        MARKS.map((mark) => (
          <span
            key={mark.label}
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-ink/50"
            style={{ bottom: percent(mark.share * valueHeight) }}
          >
            <span className="absolute right-1 bottom-0 text-xs text-ink">{mark.label}</span>
          </span>
        ))}
    </span>
  );
}
