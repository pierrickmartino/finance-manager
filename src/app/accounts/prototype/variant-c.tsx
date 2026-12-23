'use client';
/** PROTOTYPE: throwaway, see README.md. Variant C, organised for comparison. */

import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { RollingAmount } from '@/components/rolling-amount';
import {
  BADGE_CLASS,
  CHOICE_PILL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@/components/surface';
import { Change, SlidingSegments, Spark, SPRING, STILL } from './parts';
import { chfAt, groupLines, isLeftOut, last, sumAt, type Line, type PrototypeData } from './types';

type Grouping = 'none' | 'group' | 'kind' | 'currency';
type SortKey = 'listed' | 'name' | 'balance' | 'month' | 'quarter' | 'year';

const GROUPINGS = [
  { value: 'group', label: 'Bank' },
  { value: 'kind', label: 'Kind' },
  { value: 'currency', label: 'Currency' },
  { value: 'none', label: 'Ungrouped' },
] as const;

const GRID =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-3 md:grid-cols-[minmax(0,1.5fr)_6rem_9.5rem_8rem] xl:grid-cols-[minmax(0,1.6fr)_8rem_10rem_9rem_9rem_9rem_minmax(5rem,0.6fr)]';
const FROM_MD = 'hidden md:block';
const FROM_XL = 'hidden xl:block';

/** The change in CHF since an earlier date; null when either end is missing. */
function changeSince(line: Line, index: number): number | null {
  const now = line.chf.at(-1) ?? null;
  const then = line.chf[index] ?? null;
  return now === null || then === null ? null : now - then;
}

const sumChanges = (lines: readonly Line[], index: number): number =>
  lines.reduce((sum, line) => sum + (changeSince(line, index) ?? 0), 0);

export function VariantC({ data }: { data: PrototypeData }) {
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  const end = last(data);
  const yearEnd = data.dates.indexOf(`${Number(data.dates[end]!.slice(0, 4)) - 1}-12-31`);
  const since = {
    month: Math.max(0, end - 1),
    quarter: Math.max(0, end - 3),
    year: Math.max(0, yearEnd),
  };
  const [grouping, setGrouping] = useState<Grouping>('group');
  const [sort, setSort] = useState<SortKey>('listed');
  const [offKinds, setOffKinds] = useState<readonly string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [pointedId, setPointedId] = useState<string | null>(null);

  const kinds = [...new Set(data.lines.map((line) => line.kind))];
  const shown = data.lines.filter((line) => !offKinds.includes(line.kind));
  const largest = Math.max(...shown.map((line) => Math.abs(chfAt(line, end))), 1);

  const rank: Record<SortKey, (line: Line) => number> = {
    listed: () => 0,
    name: () => 0,
    balance: (line) => chfAt(line, end),
    month: (line) => changeSince(line, since.month) ?? 0,
    quarter: (line) => changeSince(line, since.quarter) ?? 0,
    year: (line) => changeSince(line, since.year) ?? 0,
  };
  const sorted =
    sort === 'listed'
      ? shown
      : sort === 'name'
        ? [...shown].sort((a, b) => a.name.localeCompare(b.name))
        : [...shown].sort((a, b) => rank[sort](b) - rank[sort](a));
  const groups = groupLines(sorted, (line) => (grouping === 'none' ? '' : line[grouping]));
  // One flat list of heads and rows, so a row glides from one group to another.
  const entries = groups.flatMap(({ key, lines }) => [
    ...(grouping === 'none' ? [] : [{ type: 'head' as const, key, lines }]),
    ...lines.map((line) => ({ type: 'line' as const, line })),
  ]);
  const isPartial = shown.some((line) => isLeftOut(line, end));
  const head = (key: SortKey, label: string, className = '') => (
    <SortHead
      label={label}
      isOn={sort === key}
      onClick={() => setSort(sort === key ? 'listed' : key)}
      className={className}
    />
  );

  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <div>
            <p className="text-sm text-ink-soft">
              {offKinds.length === 0
                ? data.label
                : `Total of ${shown.length} of ${data.lines.length} lines`}
            </p>
            <p className={`${HEADLINE_AMOUNT_CLASS} sm:text-4xl`}>
              <RollingAmount text={fmt.amount(sumAt(shown, end), { currency: 'CHF' })} />
              {isPartial && <span className="text-base text-muted"> (partial)</span>}
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            {[since.month, since.quarter, since.year].map((index, i) => (
              <div key={i}>
                <dt className="text-xs text-muted">Since {fmt.date(data.dates[index]!)}</dt>
                <dd className="text-lg">
                  <Change isRolling minor={sumChanges(shown, index)} />
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Kinds counted" className="flex flex-wrap gap-1.5">
            {kinds.map((kind) => {
              const isOn = !offKinds.includes(kind);
              return (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={isOn}
                  onClick={() =>
                    setOffKinds(
                      isOn ? [...offKinds, kind] : offKinds.filter((other) => other !== kind),
                    )
                  }
                  className={CHOICE_PILL_CLASS[isOn ? 'on' : 'off']}
                >
                  {kind}
                </button>
              );
            })}
          </div>
          <SlidingSegments
            label="Group by"
            options={GROUPINGS}
            value={grouping}
            onChange={setGrouping}
          />
        </div>

        <div className="overflow-clip rounded-lg border border-rule bg-surface">
          <div
            className={`${GRID} sticky top-12 z-10 border-b border-rule-strong bg-surface py-2 text-xs text-muted lg:top-0`}
          >
            {head('name', 'Name')}
            <span className={FROM_MD}>Three years</span>
            {head('balance', 'Balance', 'justify-self-end')}
            {head(
              'month',
              `Since ${fmt.date(data.dates[since.month]!)}`,
              `${FROM_MD} justify-self-end`,
            )}
            {head(
              'quarter',
              `Since ${fmt.date(data.dates[since.quarter]!)}`,
              `${FROM_XL} justify-self-end`,
            )}
            {head(
              'year',
              `Since ${fmt.date(data.dates[since.year]!)}`,
              `${FROM_XL} justify-self-end`,
            )}
            <span className={FROM_XL}>Size in CHF</span>
          </div>
          <ul onPointerLeave={() => setPointedId(null)}>
            <AnimatePresence initial={false} mode="popLayout">
              {entries.map((entry) =>
                entry.type === 'head' ? (
                  <motion.li
                    key={`head-${grouping}-${entry.key}`}
                    layout="position"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className={`${GRID} border-t border-rule bg-sunken/50 py-1.5 text-sm font-semibold first:border-t-0`}
                  >
                    <h2 className="truncate">{entry.key}</h2>
                    <span className={FROM_MD} />
                    <span className="text-right">
                      <RollingAmount
                        text={fmt.amount(sumAt(entry.lines, end), { currency: 'CHF' })}
                      />
                    </span>
                    {[since.month, since.quarter, since.year].map((index, i) => (
                      <span key={i} className={`text-right ${i === 0 ? FROM_MD : FROM_XL}`}>
                        <Change minor={sumChanges(entry.lines, index)} />
                      </span>
                    ))}
                    <span className={FROM_XL} />
                  </motion.li>
                ) : (
                  <StatementRow
                    key={entry.line.id}
                    line={entry.line}
                    dates={data.dates}
                    since={[since.month, since.quarter, since.year]}
                    share={Math.abs(chfAt(entry.line, end)) / largest}
                    isPointed={pointedId === entry.line.id}
                    isOpen={openId === entry.line.id}
                    onPoint={() => setPointedId(entry.line.id)}
                    onToggle={() => setOpenId(openId === entry.line.id ? null : entry.line.id)}
                  />
                ),
              )}
            </AnimatePresence>
          </ul>
          {entries.length === 0 && (
            <p className="px-3 py-6 text-sm text-muted">Every kind is left out.</p>
          )}
        </div>
        <p className="text-xs text-muted">
          Balances are in their own Currency; changes and totals in CHF, currency moves included.
        </p>
      </section>
    </MotionConfig>
  );
}

function SortHead({
  label,
  isOn,
  onClick,
  className,
}: {
  label: string;
  isOn: boolean;
  onClick: () => void;
  className: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      title={isOn ? 'Back to the listed order' : `Sort by ${label.toLowerCase()}`}
      onClick={onClick}
      className={`touch-target relative text-left font-medium whitespace-nowrap hover:text-ink ${isOn ? 'text-ink' : ''} ${className}`}
    >
      {label}
      {isOn && (
        <motion.span
          layoutId="sorted-column"
          className="absolute inset-x-0 -bottom-2 h-0.5 bg-accent-ink"
        />
      )}
    </button>
  );
}

function StatementRow({
  ref,
  line,
  dates,
  since,
  share,
  isPointed,
  isOpen,
  onPoint,
  onToggle,
}: {
  ref?: React.Ref<HTMLLIElement>;
  line: Line;
  dates: string[];
  since: number[];
  share: number;
  isPointed: boolean;
  isOpen: boolean;
  onPoint: () => void;
  onToggle: () => void;
}) {
  const fmt = useFormatter();
  const end = dates.length - 1;
  const now = line.native[end] ?? null;
  const isNegative = (line.chf[end] ?? 0) < 0;
  return (
    <motion.li
      ref={ref}
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onPointerEnter={onPoint}
      className="relative border-t border-rule text-sm first:border-t-0"
    >
      {isPointed && (
        <motion.span
          layoutId="pointed-row"
          transition={{ type: 'spring', stiffness: 700, damping: 50 }}
          className="absolute inset-0 bg-sunken"
        />
      )}
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className={`relative w-full py-2 text-left -outline-offset-2 ${GRID}`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Logo name={line.group} logoUrl={line.logoUrl} size="sm" />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="truncate font-medium">{line.name}</span>
              {line.hasMismatch && <span className={BADGE_CLASS.warning}>Mismatch</span>}
            </span>
            <span className="block truncate text-xs text-muted">
              {line.group === line.kind ? line.kind : `${line.group} · ${line.kind}`}
            </span>
          </span>
        </span>
        <span className={FROM_MD}>
          <Spark values={line.native} className="h-6 w-full text-ink-soft" />
        </span>
        <span className="text-right tabular-nums">
          {now === null ? (
            <span className="text-muted">Not open yet</span>
          ) : (
            fmt.amount(now, { currency: line.currency })
          )}
          {isLeftOut(line, end) && <span className="block text-xs text-warning">No FX rate</span>}
        </span>
        {since.map((index, i) => (
          <span key={i} className={`text-right ${i === 0 ? FROM_MD : FROM_XL}`}>
            <Change minor={changeSince(line, index)} />
          </span>
        ))}
        <span className={`${FROM_XL} h-1.5`}>
          <motion.span
            initial={false}
            animate={{ width: `${Math.max(share * 100, 1)}%` }}
            className={`block h-full rounded-sm ${isNegative ? 'border border-ink-soft' : 'bg-ink-soft'}`}
          />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: 'auto' }}
            exit={{ height: 0 }}
            className="relative overflow-hidden"
          >
            <RowDetail line={line} dates={dates} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

function RowDetail({ line, dates }: { line: Line; dates: string[] }) {
  const fmt = useFormatter();
  const known = line.native.flatMap((minor, i) => (minor === null ? [] : [{ minor, i }]));
  const byAmount = [...known].sort((a, b) => a.minor - b.minor);
  const marks = [
    ['Lowest', byAmount[0]],
    ['Highest', byAmount.at(-1)],
  ] as const;
  return (
    <div className="grid gap-x-8 gap-y-4 px-3 pt-1 pb-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:pl-12">
      <div>
        <Spark
          values={line.native}
          isFilled
          className="h-32 w-full border-b border-rule text-ink"
        />
        <p className="flex justify-between pt-1 text-xs text-muted">
          <span>{fmt.date(dates[0]!)}</span>
          <span>{fmt.date(dates.at(-1)!)}</span>
        </p>
      </div>
      <div className="flex flex-col items-start gap-3">
        <dl className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
          {marks.map(
            ([label, mark]) =>
              mark && (
                <div key={label} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-right tabular-nums">
                    {fmt.amount(mark.minor)}{' '}
                    <span className="text-xs text-muted">{fmt.date(dates[mark.i]!)}</span>
                  </dd>
                </div>
              ),
          )}
          <dt className="text-muted">IBAN</dt>
          <dd className="truncate text-right">{line.iban ?? '—'}</dd>
        </dl>
        <Link href={line.href} className={SECONDARY_BUTTON_CLASS}>
          Open {line.name} →
        </Link>
      </div>
    </div>
  );
}
