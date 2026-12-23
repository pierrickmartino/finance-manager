'use client';

/*
 * PROTOTYPE, throwaway. B, Exchange: the Banks on one line and the Transfers between them as arcs,
 * as thick as their CHF. Over the line money goes right, under it left. Pointing at a month
 * narrows everything to it; picking a Bank keeps its arcs and runs them the way the money goes.
 */
import { motion, useReducedMotion } from 'motion/react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { RollingAmount } from '@/components/rolling-amount';
import {
  GROUP_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  SECTION_TITLE_CLASS,
  SMALL_BUTTON_CLASS,
} from '@/components/surface';
import {
  AccountRows,
  BankNotes,
  STILL,
  sum,
  usePicked,
  type ProtoBank,
  type VariantProps,
} from './shared';

const HEIGHT = 380;
const MIDDLE = HEIGHT / 2;
const THICKEST = 26;
/** Room the Banks' names take around the line. */
const NODE_ROOM = 34;

interface Moved {
  key: string;
  from: ProtoBank;
  to: ProtoBank;
  chfMinor: number;
  count: number;
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(960);
  useLayoutEffect(() => {
    const element = ref.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

export function VariantB({ banks, flows, months }: VariantProps) {
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  const [ref, width] = useWidth();
  const [picked, pick] = usePicked();
  const [pointedBank, setPointedBank] = useState<string | null>(null);
  const [pointedKey, setPointedKey] = useState<string | null>(null);
  const [month, setMonth] = useState<number | null>(null);
  const [pointedMonth, setPointedMonth] = useState<number | null>(null);

  const at = pointedMonth ?? month;
  const byId = new Map(banks.map((bank) => [bank.id, bank]));
  const moved: Moved[] = flows.map(({ key, from, to, byMonth, countByMonth }) => ({
    key,
    from: byId.get(from)!,
    to: byId.get(to)!,
    chfMinor: at === null ? sum(byMonth) : byMonth[at]!,
    count: at === null ? sum(countByMonth) : countByMonth[at]!,
  }));
  const between = moved.filter(({ from, to }) => from !== to);
  const within = moved.filter(({ from, to, count }) => from === to && count > 0);
  const thickestMinor = Math.max(1, ...between.map(({ chfMinor }) => chfMinor));
  const active = pointedBank ?? picked;
  const touches = ({ key, from, to }: Moved) =>
    pointedKey ? key === pointedKey : !active || from.id === active || to.id === active;

  const x = (bank: ProtoBank) => (width * (banks.indexOf(bank) + 0.5)) / banks.length;
  const farthest = Math.max(1, ...between.map(({ from, to }) => Math.abs(x(from) - x(to))));
  const bank = picked ? byId.get(picked) : undefined;
  const label = at === null ? 'the last 12 months' : fmt.period(months[at]!);

  return (
    <div className="flex flex-col gap-6">
      <p className="flex flex-col">
        <span className="text-sm text-muted">Transfers between Banks · {label}</span>
        <span className={HEADLINE_AMOUNT_CLASS}>
          <RollingAmount
            text={fmt.amount(sum(between.map((m) => m.chfMinor)), { currency: 'CHF' })}
          />
        </span>
      </p>

      <div ref={ref} className="relative" style={{ height: HEIGHT }}>
        <svg
          width={width}
          height={HEIGHT}
          className="absolute inset-0 overflow-visible"
          aria-hidden
        >
          <line x1={0} x2={width} y1={MIDDLE} y2={MIDDLE} className="stroke-rule" />
          {between.map((flow) => {
            const from = x(flow.from);
            const to = x(flow.to);
            const rx = Math.abs(to - from) / 2;
            const ry = NODE_ROOM + ((MIDDLE - NODE_ROOM - THICKEST) * rx * 2) / farthest;
            const arc = `M${from},${MIDDLE} A${rx},${ry} 0 0 1 ${to},${MIDDLE}`;
            const isOver = to > from;
            const isLit = touches(flow) && flow.chfMinor > 0;
            const isMarked = isLit && (pointedKey !== null || active !== null);
            const top = isOver ? MIDDLE - ry : MIDDLE + ry;
            const tip = isOver ? 5 : -5;
            return (
              <g key={flow.key}>
                <motion.path
                  d={arc}
                  fill="none"
                  initial={false}
                  animate={{
                    strokeWidth:
                      flow.chfMinor > 0
                        ? Math.max(1.5, (flow.chfMinor / thickestMinor) * THICKEST)
                        : 0,
                    opacity: isLit ? (isMarked ? 0.95 : 0.6) : 0.12,
                  }}
                  className={isMarked ? 'stroke-ramp-3' : 'stroke-ramp-4'}
                  onPointerEnter={() => setPointedKey(flow.key)}
                  onPointerLeave={() => setPointedKey(null)}
                />
                {isMarked && !isReduced && (
                  <motion.path
                    d={arc}
                    fill="none"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeDasharray="1 17"
                    className="pointer-events-none stroke-ink"
                    initial={{ strokeDashoffset: 0 }}
                    animate={{ strokeDashoffset: -18 }}
                    transition={{ duration: 0.7, ease: 'linear', repeat: Infinity }}
                  />
                )}
                {isLit && (
                  <path
                    d={`M${(from + to) / 2 - tip},${top - 5} L${(from + to) / 2 + tip},${top} L${(from + to) / 2 - tip},${top + 5}`}
                    fill="none"
                    strokeWidth={1.75}
                    className="pointer-events-none stroke-ink"
                  />
                )}
              </g>
            );
          })}
        </svg>
        <ul>
          {banks.map((node) => {
            const isActive = node.id === active;
            return (
              <li
                key={node.id}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: x(node), top: MIDDLE, width: width / banks.length - 4 }}
              >
                <button
                  type="button"
                  aria-pressed={node.id === picked}
                  onClick={() => pick(node.id === picked ? null : node.id)}
                  onPointerEnter={() => setPointedBank(node.id)}
                  onPointerLeave={() => setPointedBank(null)}
                  className="mx-auto flex max-w-full flex-col items-center"
                >
                  <span
                    className={`rounded-lg border bg-paper p-1.5 ${isActive ? 'border-accent-ink' : 'border-rule-strong'}`}
                  >
                    <Logo name={node.name} logoUrl={node.logo} />
                  </span>
                  <span
                    className={`absolute top-full mt-1 max-w-full truncate rounded-sm bg-paper px-1 text-xs ${isActive ? 'font-medium text-ink' : 'text-ink-soft'}`}
                  >
                    {node.name}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <MonthStrip
        months={months}
        totals={months.map((_, i) =>
          sum(flows.filter((f) => f.from !== f.to).map((f) => f.byMonth[i]!)),
        )}
        month={month}
        onPick={setMonth}
        onPoint={setPointedMonth}
      />

      {bank ? (
        <div className="grid gap-x-10 gap-y-6 border-t border-rule pt-5 md:grid-cols-2">
          <div className="flex flex-col gap-5">
            <h2 className={SECTION_TITLE_CLASS}>{bank.name}</h2>
            <FlowList
              title="Came in from"
              flows={between.filter((m) => m.to === bank)}
              other="from"
              onPoint={setPointedKey}
            />
            <FlowList
              title="Went out to"
              flows={between.filter((m) => m.from === bank)}
              other="to"
              onPoint={setPointedKey}
            />
            <Within flows={within.filter((m) => m.from === bank)} />
          </div>
          <div className="flex flex-col gap-3">
            <p className="flex items-baseline justify-between text-sm">
              <span className={GROUP_LABEL_CLASS}>Held today</span>
              <span className="font-medium tabular-nums">
                {fmt.amount(bank.chfMinor, { currency: 'CHF' })}
              </span>
            </p>
            <AccountRows bank={bank} />
            <BankNotes bank={bank} />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 border-t border-rule pt-5">
          <FlowList title="Largest first" flows={between} other="both" onPoint={setPointedKey} />
          <Within flows={within} />
        </div>
      )}
    </div>
  );
}

interface MonthStripProps {
  months: string[];
  totals: number[];
  month: number | null;
  onPick: (month: number | null) => void;
  onPoint: (month: number | null) => void;
}

function MonthStrip({ months, totals, month, onPick, onPoint }: MonthStripProps) {
  const fmt = useFormatter();
  const most = Math.max(1, ...totals);
  return (
    <div className="flex items-end gap-3">
      <ul className="flex min-w-0 flex-1 gap-0.5 sm:gap-1" onPointerLeave={() => onPoint(null)}>
        {months.map((key, i) => (
          <li key={key} className="min-w-0 flex-1">
            <button
              type="button"
              aria-pressed={month === i}
              aria-label={`${fmt.period(key)}, ${fmt.amount(totals[i]!, { currency: 'CHF' })}`}
              onClick={() => onPick(month === i ? null : i)}
              onPointerEnter={(event) => event.pointerType === 'mouse' && onPoint(i)}
              className={`flex w-full flex-col gap-1 rounded-md px-0.5 pt-1 hover:bg-sunken ${month === i ? 'bg-accent-tint' : ''}`}
            >
              <span className="flex h-12 items-end">
                <span
                  className="w-full rounded-sm bg-ramp-3"
                  style={{ height: `${Math.max(2, (totals[i]! / most) * 100)}%` }}
                />
              </span>
              <span className="truncate text-center text-xs text-muted">
                {fmt.period(key).slice(0, 1)}
                <span className="hidden sm:inline">{fmt.period(key).slice(1, 3)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={month === null}
        onClick={() => onPick(null)}
        className={`shrink-0 ${SMALL_BUTTON_CLASS}`}
      >
        All 12
      </button>
    </div>
  );
}

interface FlowListProps {
  title: string;
  flows: Moved[];
  /** Which side a row names. */
  other: 'from' | 'to' | 'both';
  onPoint: (key: string | null) => void;
}

function FlowList({ title, flows, other, onPoint }: FlowListProps) {
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  const rows = flows.filter((f) => f.count > 0).sort((a, b) => b.chfMinor - a.chfMinor);
  const most = Math.max(1, ...rows.map((row) => row.chfMinor));
  return (
    <section>
      <h3 className={`mb-1 ${GROUP_LABEL_CLASS}`}>{title}</h3>
      {rows.length === 0 && <p className="text-sm text-muted">No Transfers.</p>}
      <ul className="text-sm">
        {rows.map((row) => (
          <motion.li
            key={row.key}
            layout="position"
            onPointerEnter={() => onPoint(row.key)}
            onPointerLeave={() => onPoint(null)}
            className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 rounded-md px-2 py-1.5 hover:bg-sunken sm:grid-cols-[14rem_minmax(0,1fr)_9rem]"
          >
            <span className="truncate">
              {other === 'both' ? `${row.from.name} → ${row.to.name}` : row[other].name}
              <span className="text-muted"> · {row.count}×</span>
            </span>
            <span className="hidden h-1.5 sm:block">
              <motion.span
                className="block h-full rounded-sm bg-ramp-3"
                initial={false}
                animate={{ width: `${(row.chfMinor / most) * 100}%` }}
                transition={isReduced ? STILL : undefined}
              />
            </span>
            <span className="text-right tabular-nums">
              {fmt.amount(row.chfMinor, { currency: 'CHF' })}
            </span>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}

function Within({ flows }: { flows: Moved[] }) {
  const fmt = useFormatter();
  if (flows.length === 0) return null;
  return (
    <p className="text-xs text-muted tabular-nums">
      Not drawn, within a Bank:{' '}
      {flows
        .map((f) => `${f.from.name} ${fmt.amount(f.chfMinor, { currency: 'CHF' })} (${f.count}×)`)
        .join(', ')}
    </p>
  );
}
