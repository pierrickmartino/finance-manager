'use client';

/* PROTOTYPE, throwaway. B: size and change on one scale. No ring: a bar per Category for now, a
 * mark where it stood then, and the stretch between them coloured by whether it is good. */

import { useFormatter } from '@/components/formatter-provider';
import { toneOf } from '../../key-figure-change';
import { rowChangeText } from '../card-change';
import { percent } from '../ring';
import { RowShell } from './row-shell';
import type { ThenAndNow } from './then-and-now';

const gapClassOf = (isGood: boolean | null) =>
  isGood === null ? 'border-muted' : isGood ? 'border-positive' : 'border-negative';

export function VariantB({ parts }: { parts: ThenAndNow[] }) {
  const fmt = useFormatter();
  const whole = (minor: number) => fmt.amount(minor, { isWhole: true });
  const top = Math.max(...parts.flatMap(({ now, then }) => [now, then]), 1);
  const total = parts.reduce((sum, { now }) => sum + Math.abs(now), 0) || 1;
  const x = (minor: number) => (Math.max(minor, 0) / top) * 100;

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="flex justify-end gap-4 px-2 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-4 bg-rule-strong" /> Now
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3.5 w-0.5 bg-ink" /> Then
        </span>
      </figcaption>
      <ul>
        {parts.map((part) => (
          <li key={part.key}>
            <RowShell
              part={part}
              label={`${part.fullName}: ${whole(part.now)}, then ${whole(part.then)}`}
              className="flex flex-col gap-1 py-1.5"
            >
              <span className="flex items-baseline gap-2 tabular-nums">
                <span className={`truncate ${part.now === 0 ? 'text-muted' : ''}`}>
                  {part.name}
                </span>
                <span className="text-xs text-muted">
                  {part.now === 0 ? 'none now' : percent(Math.abs(part.now) / total)}
                </span>
                <span className={`ml-auto text-xs ${toneOf(part.isGood)}`}>
                  {rowChangeText({ ...part, amount: part.delta }, fmt)}
                </span>
                <span className="min-w-16 text-right">{whole(part.now)}</span>
              </span>
              <span className="relative block h-3.5" aria-hidden>
                <span
                  className="absolute top-1/2 left-0 h-2 -translate-y-1/2"
                  style={{ width: `${x(part.now)}%`, background: 'var(--color-rule-strong)' }}
                />
                <span
                  className={`absolute top-1/2 h-2 -translate-y-1/2 border ${gapClassOf(part.isGood)} ${part.delta > 0 ? 'bg-current' : ''} ${toneOf(part.isGood)}`}
                  style={{
                    left: `${Math.min(x(part.now), x(part.then))}%`,
                    width: `${Math.abs(x(part.now) - x(part.then))}%`,
                  }}
                />
                <span
                  className="absolute top-0 h-3.5 w-0.5 -translate-x-1/2 bg-ink"
                  style={{ left: `${x(part.then)}%` }}
                />
              </span>
            </RowShell>
          </li>
        ))}
      </ul>
    </figure>
  );
}
