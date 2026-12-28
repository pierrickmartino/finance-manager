'use client';

/* PROTOTYPE, throwaway. C: the change leads. Categories ranked by how much they moved, bars left
 * and right of zero, between the total then and the total now: a statement that adds up. */

import { useFormatter } from '@/components/formatter-provider';
import { toneOf } from '../../key-figure-change';
import { rowChangeText } from '../card-change';
import { RowShell } from './row-shell';
import type { ThenAndNow } from './then-and-now';

const GRID = 'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_4rem_4rem] items-center gap-3';

export function VariantC({ parts }: { parts: ThenAndNow[] }) {
  const fmt = useFormatter();
  const whole = (minor: number) => fmt.amount(minor, { isWhole: true });
  const moved = [...parts].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const top = Math.max(...parts.map(({ delta }) => Math.abs(delta)), 1);
  const total = (of: 'now' | 'then') => parts.reduce((sum, part) => sum + part[of], 0);

  const note = (part: ThenAndNow): string => {
    if (part.now === 0) return 'none now';
    if (part.then === 0) return 'new';
    if (part.percent === null || part.delta === 0) return '';
    return `${part.delta > 0 ? '+' : '-'}${fmt.percent(Math.abs(part.percent))}`;
  };

  return (
    <div className="flex flex-col text-sm tabular-nums">
      <div className={`${GRID} px-2 pb-1 text-xs text-muted`}>
        <span />
        <span className="flex justify-between">
          <span>less</span>
          <span>more</span>
        </span>
        <span className="text-right">Change</span>
        <span className="text-right">Now</span>
      </div>
      <TotalRow label="Spent then" amount={whole(total('then'))} />
      <ul className="border-y border-rule py-1">
        {moved.map((part) => (
          <li key={part.key}>
            <RowShell
              part={part}
              label={`${part.fullName}: change ${whole(part.delta)}, now ${whole(part.now)}`}
              className={`${GRID} py-1.5`}
            >
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                <span className="truncate">{part.name}</span>
                <span className="text-xs text-muted">{note(part)}</span>
              </span>
              <span className={`relative block h-4 ${toneOf(part.isGood)}`} aria-hidden>
                <span className="absolute -inset-y-1.5 left-1/2 w-px bg-rule-strong" />
                <span
                  className="absolute inset-y-0.5 bg-current"
                  style={{
                    [part.delta < 0 ? 'right' : 'left']: '50%',
                    width: `${(Math.abs(part.delta) / top) * 50}%`,
                  }}
                />
              </span>
              <span className={`text-right ${toneOf(part.isGood)}`}>
                {rowChangeText({ ...part, amount: part.delta }, fmt)}
              </span>
              <span className="text-right text-muted">
                {part.now === 0 ? '–' : whole(part.now)}
              </span>
            </RowShell>
          </li>
        ))}
      </ul>
      <TotalRow label="Spent now" amount={whole(total('now'))} isStrong />
    </div>
  );
}

interface TotalRowProps {
  label: string;
  amount: string;
  isStrong?: boolean;
}

function TotalRow({ label, amount, isStrong = false }: TotalRowProps) {
  return (
    <div className={`flex justify-between px-2 py-2 ${isStrong ? 'font-semibold' : 'text-muted'}`}>
      <span>{label}</span>
      <span>{amount}</span>
    </div>
  );
}
