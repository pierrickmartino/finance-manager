'use client';

import type { ReactElement } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { useFormatter } from '@/components/formatter-provider';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import { bridgeMarks, type StepMark } from '@/lib/financial-health/bridge-marks';
import type { BridgeEnd, NetWorthBridge } from '@/lib/financial-health/wealth';

const percent = (share: number): string => `${share * 100}%`;

/** A line across the track where Net worth stands. */
function EndMark({ at }: { at: number }) {
  return (
    <span
      className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-ink"
      style={{ left: percent(at) }}
    />
  );
}

/** A step's bar: the ramp's teal up, its clay down. Neither is a status: no step is good or bad. */
function StepBar({ mark: { start, width }, isDown }: { mark: StepMark; isDown: boolean }) {
  return (
    <span
      className={`absolute inset-y-0.5 min-w-0.5 rounded-xs ${isDown ? 'bg-ramp-below' : 'bg-ramp-3'}`}
      style={{ left: percent(start), width: percent(width) }}
    />
  );
}

/**
 * Wealth accumulation's bridge: opening Net worth, a bar for each thing that moved it, starting
 * where the one before ended, and closing Net worth. Every amount stands beside its bar in text,
 * with its sign, so the bars are decorative.
 */
export function NetWorthBridgeChart({ bridge }: { bridge: NetWorthBridge }): ReactElement {
  const fmt = useFormatter();
  const { opening, steps, closing } = bridge;
  const marks = bridgeMarks(bridge);
  const chf = (amount: number, hasPlus = false) =>
    fmt.amount(amount, { currency: BASE_CURRENCY, isWhole: true, hasPlus });
  const end = ({ date, amount, href }: BridgeEnd, label: string, at: number) => ({
    key: date,
    label,
    href,
    words: chf(amount),
    isEnd: true,
    mark: <EndMark at={at} />,
  });
  const rows = [
    end(opening, `Net worth at the end of ${fmt.date(opening.date)}`, marks.opening),
    ...steps.map(({ id, label, amount, href }, index) => ({
      key: id,
      label,
      href,
      words: chf(amount, true),
      isEnd: false,
      mark: amount !== 0 && <StepBar mark={marks.steps[index]!} isDown={amount < 0} />,
    })),
    end(closing, 'Net worth today', marks.closing),
  ];
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <figcaption className={GROUP_LABEL_CLASS}>What moved Net worth</figcaption>
      <ul aria-label="What moved Net worth" className="flex flex-col">
        {rows.map(({ key, label, href, words, isEnd, mark }) => (
          <li
            key={key}
            className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-1.5 text-sm sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_8rem] ${isEnd ? 'font-medium' : ''}`}
          >
            <span>{label}</span>
            <span
              aria-hidden
              className="relative order-last col-span-2 h-4 overflow-hidden rounded-xs bg-sunken sm:order-none sm:col-span-1"
            >
              {/* Inset, so a mark at either end shows whole. */}
              <span className="absolute inset-x-0.5 inset-y-0">{mark}</span>
            </span>
            <span className="text-right whitespace-nowrap tabular-nums">
              <FigureLink href={href}>{words}</FigureLink>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">
        The bars cover only the amounts Net worth passed through, not zero.
      </p>
    </figure>
  );
}
