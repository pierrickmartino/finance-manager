'use client';

// PROTOTYPE, throwaway: see data.ts.
import Link from 'next/link';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { RollingAmount } from '@/components/rolling-amount';
import { GROUP_LABEL_CLASS, SMALL_BUTTON_CLASS } from '@/components/surface';
import { loanToValueTone, MAX_LOAN_TO_VALUE } from '@/lib/mortgages/loan-to-value';
import { wholeChf } from '@/lib/real-estate/format';
import { realEstatePath } from '@/lib/real-estate/links';
import { LOAN_TO_VALUE_TONE_CLASS } from '../mortgages-ledger';
import { mortgagePath } from '../view';
import { LTV_MARKS, propertiesOf, STILL } from './data';
import type { ProtoData, ProtoProperty } from './data';

/** The Loan-to-value axis runs to 120%: past 100% the debt exceeds the value. */
const AXIS_MAX = 1.2;
const MAX_CHANGE = 0.5;
const FAST_SPRING = { type: 'spring', stiffness: 600, damping: 45 } as const;
const at = (share: number) => `${Math.min(100, Math.max(0, (share / AXIS_MAX) * 100))}%`;
const clampChange = (change: number) => Math.min(MAX_CHANGE, Math.max(-MAX_CHANGE, change));
const signed = (text: string, change: number) => (change > 0 ? `+${text}` : text);

const RANGE_CLASS =
  'absolute inset-0 h-full w-full cursor-ew-resize touch-pan-y appearance-none opacity-0 [&::-webkit-slider-thumb]:h-full [&::-webkit-slider-thumb]:w-px [&::-webkit-slider-thumb]:appearance-none';

/** Loan-to-value as an instrument: move the values, every Real Estate's marker answers. */
export function VariantB({ data }: { data: ProtoData }) {
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  const [changes, setChanges] = useState<Readonly<Record<string, number>>>({});
  const all = propertiesOf(data);
  const properties = all.filter((property) => property.valueMinor > 0);
  const others = all.filter((property) => property.valueMinor === 0);
  const changeOf = (id: string) => changes[id] ?? 0;
  const base = properties.reduce((total, p) => total + p.valueMinor, 0);
  const value = properties.reduce((total, p) => total + p.valueMinor * (1 + changeOf(p.id)), 0);
  const owed = properties.reduce((total, p) => total + p.owedMinor, 0);
  const change = base > 0 ? value / base - 1 : 0;
  const share = value > 0 ? owed / value : null;
  const isWhatIf = Object.values(changes).some((item) => Math.abs(item) > 0.0005);
  const setEvery = (next: number) =>
    setChanges(Object.fromEntries(properties.map((property) => [property.id, next])));

  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : FAST_SPRING}>
      <div className="flex flex-col gap-8">
        <div className="grid items-end gap-8 lg:grid-cols-[auto_minmax(0,1fr)]">
          <div>
            <p className="text-sm text-muted">
              {isWhatIf ? 'What if: Loan-to-value' : 'Loan-to-value today'}
            </p>
            <p
              className={`font-display text-6xl transition-colors sm:text-8xl ${LOAN_TO_VALUE_TONE_CLASS[loanToValueTone(share)]}`}
            >
              <RollingAmount text={share === null ? '—' : fmt.percent(share)} />
            </p>
            <p className="mt-1 text-sm text-muted tabular-nums">
              {wholeChf(owed, fmt)} owed on {wholeChf(Math.round(value), fmt)}
            </p>
          </div>
          <div className="flex flex-col gap-2 pb-1">
            <div className="flex h-8 items-center justify-between gap-4">
              <span className="text-sm">
                Every value{' '}
                <span className="font-display text-lg tabular-nums">
                  {signed(fmt.percent(change), change)}
                </span>
              </span>
              <AnimatePresence initial={false}>
                {isWhatIf && (
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className={SMALL_BUTTON_CLASS}
                    onClick={() => setChanges({})}
                  >
                    Back to today
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
            <div className="relative h-14 rounded-md has-focus-visible:outline-2 has-focus-visible:outline-accent-ink">
              <Ruler />
              <motion.span
                initial={false}
                animate={{ left: `${((change + MAX_CHANGE) / (2 * MAX_CHANGE)) * 100}%` }}
                className="absolute inset-y-0 w-1 -translate-x-1/2 rounded-full bg-accent"
              />
              <input
                type="range"
                aria-label="Change every Real Estate's value"
                aria-valuetext={signed(fmt.percent(change), change)}
                min={-MAX_CHANGE * 100}
                max={MAX_CHANGE * 100}
                step={0.5}
                value={change * 100}
                onChange={(event) => setEvery(Number(event.target.value) / 100)}
                className={RANGE_CLASS}
              />
            </div>
            <p className="text-xs text-muted">
              Drag to move every value, −50% to +50%. Nothing is saved.
            </p>
          </div>
        </div>

        <div className="flex flex-col">
          {properties.map((property) => (
            <Track
              key={property.id}
              property={property}
              change={changeOf(property.id)}
              onChange={(next) => setChanges({ ...changes, [property.id]: next })}
            />
          ))}
        </div>

        {others.flatMap((property) => property.mortgages).length > 0 && (
          <section>
            <h2 className={GROUP_LABEL_CLASS}>Outside the Loan-to-value: no Real Estate value</h2>
            <ul className="mt-1 text-sm">
              {others
                .flatMap((property) => property.mortgages)
                .map((mortgage) => (
                  <li
                    key={mortgage.id}
                    className="flex justify-between gap-4 border-t border-rule py-2"
                  >
                    <Link href={mortgagePath(mortgage.id)} className="hover:underline">
                      {mortgage.name}
                    </Link>
                    <span className="tabular-nums">
                      {wholeChf(0 - (mortgage.outstandingBalanceMinor ?? 0), fmt)}
                    </span>
                  </li>
                ))}
            </ul>
          </section>
        )}
      </div>
    </MotionConfig>
  );
}

function Ruler() {
  return (
    <span aria-hidden className="absolute inset-0 flex items-center justify-between">
      {Array.from({ length: 41 }, (_, index) => (
        <span
          key={index}
          className={`w-px ${index === 20 ? 'h-full bg-ink' : index % 4 === 0 ? 'h-1/2 bg-rule-strong' : 'h-1/4 bg-rule-strong'}`}
        />
      ))}
    </span>
  );
}

interface TrackProps {
  property: ProtoProperty;
  /** Its value's change, 0.1 for +10%. */
  change: number;
  onChange: (change: number) => void;
}

function Track({ property, change, onChange }: TrackProps) {
  const fmt = useFormatter();
  const { name, valueMinor, owedMinor, mortgages } = property;
  const value = valueMinor * (1 + change);
  const share = owedMinor / value;
  const tone = LOAN_TO_VALUE_TONE_CLASS[loanToValueTone(share)];
  // The value at which the debt is 80% of it, against the value shown.
  const toMaximum = owedMinor / MAX_LOAN_TO_VALUE / value - 1;

  return (
    <section className="grid gap-x-8 gap-y-3 border-t border-rule py-5 lg:grid-cols-[14rem_minmax(0,1fr)_11rem]">
      <div className="min-w-0">
        <h2 className="truncate font-medium">
          <Link href={realEstatePath(property.id)} className="hover:underline">
            {name}
          </Link>
        </h2>
        <ul className="mt-1 text-xs text-muted">
          {mortgages.map((mortgage) => (
            <li key={mortgage.id} className="flex justify-between gap-2">
              <Link
                href={mortgagePath(mortgage.id)}
                className="truncate hover:text-ink hover:underline"
              >
                {mortgage.name}
              </Link>
              <span className="tabular-nums">
                {wholeChf(0 - (mortgage.outstandingBalanceMinor ?? 0), fmt)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="relative h-12 overflow-hidden rounded-md bg-sunken has-focus-visible:outline-2 has-focus-visible:outline-accent-ink">
          <span
            className="absolute inset-y-0 bg-warning-tint"
            style={{
              left: at(LTV_MARKS[0]!.share),
              right: `calc(100% - ${at(MAX_LOAN_TO_VALUE)})`,
            }}
          />
          <span
            className="absolute inset-y-0 right-0 bg-negative-tint"
            style={{ left: at(MAX_LOAN_TO_VALUE) }}
          />
          <motion.span
            initial={false}
            animate={{ width: at(share) }}
            className="absolute inset-y-0 left-0 bg-ink/15"
          />
          <span
            className="absolute inset-y-0 border-l border-dashed border-ink-soft"
            style={{ left: at(owedMinor / valueMinor) }}
          />
          <motion.span
            initial={false}
            animate={{ left: at(share) }}
            className="absolute inset-y-1 w-1.5 -translate-x-1/2 rounded-full bg-ink"
          />
          {owedMinor > 0 && (
            <input
              type="range"
              aria-label={`Loan-to-value of ${name}`}
              aria-valuetext={fmt.percent(share)}
              min={1}
              max={AXIS_MAX * 100}
              step={0.5}
              value={Math.min(AXIS_MAX, share) * 100}
              onChange={(event) =>
                onChange(
                  clampChange(owedMinor / (Number(event.target.value) / 100) / valueMinor - 1),
                )
              }
              className={RANGE_CLASS}
            />
          )}
        </div>
        <div className="relative mt-1 h-4 text-xs text-muted">
          {[{ share: 0, label: '0%' }, ...LTV_MARKS, { share: 1, label: '100%' }].map((mark) => (
            <span
              key={mark.label}
              className={`absolute ${mark.share > 0 ? '-translate-x-1/2' : ''}`}
              style={{ left: at(mark.share) }}
            >
              {mark.label}
            </span>
          ))}
        </div>
      </div>

      <div className="lg:text-right">
        <p className={`font-display text-2xl transition-colors ${tone}`}>
          <RollingAmount text={fmt.percent(share)} />
        </p>
        <p className="text-xs text-muted tabular-nums">
          Equity {wholeChf(Math.round(value - owedMinor), fmt)}
        </p>
        {owedMinor > 0 && (
          <p className="text-xs text-muted tabular-nums">
            {toMaximum <= 0
              ? `Can fall ${fmt.percent(0 - toMaximum)} before 80%`
              : `Must rise ${fmt.percent(toMaximum)} to reach 80%`}
          </p>
        )}
      </div>
    </section>
  );
}
