'use client';

import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { useFormatter } from '@/components/formatter-provider';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import type { CategoryChange, CategoryChanges } from '@/lib/financial-health/spending';
import { changeWords, valueWords } from '@/lib/financial-health/words';
import type { Formatter } from '@/lib/format';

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

const chf = (amount: number, fmt: Formatter) => valueWords({ unit: 'chf', amount }, fmt);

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
  const words = changeWords({ unit: 'chf', amount, percent }, fmt);
  return (
    <li className="flex flex-col gap-1 py-1.5 text-sm">
      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="min-w-0 wrap-anywhere">{label}</span>{' '}
        <span className="ml-auto whitespace-nowrap tabular-nums">
          <FigureLink href={href}>{words}</FigureLink>
        </span>
      </span>{' '}
      <span aria-hidden className="h-3 overflow-hidden rounded-xs bg-sunken">
        <span
          className={`block h-full min-w-0.5 rounded-xs ${bar}`}
          style={{ width: `${(Math.abs(amount) / scale) * 100}%` }}
        />
      </span>
      <span className="text-xs text-muted tabular-nums">
        from {chf(earlier, fmt)} to {chf(now, fmt)}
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
  const { label, note, increases, decreases } = changes;
  const scale = Math.max(...[...increases, ...decreases].map(({ amount }) => Math.abs(amount)));
  return (
    <figure aria-label={TITLE} className="flex min-w-0 flex-col gap-3">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className={GROUP_LABEL_CLASS}>{TITLE}</span>
        <span className="text-xs text-muted">{note ?? `Expense, ${label}`}</span>
      </figcaption>
      {note === null && (
        <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
          {SIDES.map(({ id, label: side, none, bar }) => (
            <div key={id} className="min-w-0">
              <p className="text-sm font-medium">{side}</p>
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
