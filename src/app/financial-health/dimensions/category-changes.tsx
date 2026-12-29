'use client';

import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { useFormatter } from '@/components/formatter-provider';
import { BADGE_CLASS, GROUP_LABEL_CLASS } from '@/components/surface';
import type { CategoryChange, CategoryChanges } from '@/lib/financial-health/spending';
import { CONFIDENCE_WORDS } from '@/lib/financial-health/words';
import type { Formatter } from '@/lib/format';
import { ChangeFigure, Figure } from '../figure';

const TITLE = 'Category increases and decreases';

/** The ramp's teal up, its clay down, as the Net worth bridge's: a side, not a judgement. */
const SIDES = [
  {
    id: 'increases',
    label: 'Largest increases',
    none: "No Category's Expense rose.",
    bar: 'bg-ramp-3',
  },
  {
    id: 'decreases',
    label: 'Largest decreases',
    none: "No Category's Expense fell.",
    bar: 'bg-ramp-below',
  },
] as const;

/** One Category: its change, a bar of its size, then what it was and is. */
function ChangeRow({
  change,
  scale,
  bar,
  fmt,
}: {
  change: CategoryChange;
  /** The largest change drawn, either way. */
  scale: number;
  bar: string;
  fmt: Formatter;
}) {
  const { label, earlier, now, amount, percent, href } = change;
  return (
    <li className="flex flex-col gap-1 py-1.5 text-sm">
      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="min-w-0 wrap-anywhere">{label}</span>{' '}
        <span className="ml-auto whitespace-nowrap tabular-nums">
          <FigureLink href={href}>
            <ChangeFigure change={{ unit: 'chf', amount, percent }} fmt={fmt} />
          </FigureLink>
        </span>
      </span>{' '}
      <span aria-hidden className="h-3 overflow-hidden rounded-sm bg-sunken">
        <span
          className={`block h-full min-w-0.5 rounded-sm ${bar}`}
          style={{ width: `${(Math.abs(amount) / scale) * 100}%` }}
        />
      </span>
      <span className="text-xs text-muted tabular-nums">
        from <Figure value={{ unit: 'chf', amount: earlier }} fmt={fmt} /> to{' '}
        <Figure value={{ unit: 'chf', amount: now }} fmt={fmt} />
      </span>
    </li>
  );
}

/**
 * Spending structure's Categories that rose and fell most against the Comparison period, as bars on
 * one scale. Each row says its Category, its change and both amounts in text, so the bars are
 * decorative.
 */
export function CategoryChangesChart({ changes }: { changes: CategoryChanges }): ReactElement {
  const fmt = useFormatter();
  const { label, note, confidence, increases, decreases } = changes;
  const scale = Math.max(...[...increases, ...decreases].map(({ amount }) => Math.abs(amount)));
  return (
    <figure aria-label={TITLE} className="flex min-w-0 flex-col gap-3">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className={GROUP_LABEL_CLASS}>{TITLE}</span>
        <span className="text-xs text-muted">
          {note ?? `Expense, ${label}`}
          {/* Why is told by the share of the five largest Categories, in the table above. */}
          {note === null && confidence.level === 'partial' && (
            <>
              {' '}
              <span className={`${BADGE_CLASS.warning} ml-1`}>{CONFIDENCE_WORDS.partial} data</span>
            </>
          )}
        </span>
      </figcaption>
      {note === null && (
        <div className="grid gap-x-10 gap-y-5 @2xl:grid-cols-2">
          {SIDES.map(({ id, label: side, none, bar }) => (
            <div key={id} className="min-w-0">
              <p className={GROUP_LABEL_CLASS}>{side}</p>
              {changes[id].length === 0 ? (
                <p className="py-1.5 text-sm text-muted">{none}</p>
              ) : (
                <ul aria-label={side}>
                  {changes[id].map((change) => (
                    <ChangeRow key={change.key} {...{ change, scale, bar, fmt }} />
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </figure>
  );
}
