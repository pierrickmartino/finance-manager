'use client';

// PROTOTYPE, throwaway: see data.ts.
import Link from 'next/link';
import { motion, MotionConfig, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { RollingAmount } from '@/components/rolling-amount';
import { GROUP_LABEL_CLASS, SMALL_BUTTON_CLASS } from '@/components/surface';
import { loanToValueTone } from '@/lib/mortgages/loan-to-value';
import { wholeChf } from '@/lib/real-estate/format';
import { realEstatePath } from '@/lib/real-estate/links';
import { LOAN_TO_VALUE_TONE_CLASS } from '../mortgages-ledger';
import { mortgagePath, timeLeftLabel } from '../view';
import { propertiesOf, rateLabel, SPRING, STILL } from './data';
import type { ProtoData } from './data';

const DAY_MS = 86_400_000;
const YEAR_DAYS = 365;
const dayOf = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;
const dateOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

const FILLS = ['bg-ramp-2', 'bg-ramp-4', 'bg-ramp-3', 'bg-ramp-5', 'bg-ramp-1'];
const fillOf = (index: number) => FILLS[index % FILLS.length]!;

/** The debt over time: each Tranche a band that ends at its Maturity date. Scrub to read a date. */
export function VariantC({ data }: { data: ProtoData }) {
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  const properties = propertiesOf(data);
  const today = dayOf(data.overview.date);
  const all = properties
    .flatMap((property, index) =>
      property.tranches.map((tranche) => ({
        ...tranche,
        property,
        fill: fillOf(index),
        endDay: tranche.maturityDate === null ? null : dayOf(tranche.maturityDate) - today,
      })),
    )
    .sort(
      (a, b) => (a.endDay ?? Infinity) - (b.endDay ?? Infinity) || a.name.localeCompare(b.name),
    );
  const ends = all.flatMap((tranche) =>
    tranche.endDay === null ? [] : [Math.max(0, tranche.endDay)],
  );
  const span = Math.ceil(Math.max(YEAR_DAYS, ...ends) * 1.08);

  const [propertyId, setPropertyId] = useState<string | null>(null);
  const [day, setDay] = useState(ends[0] ?? 0);
  const [isDragging, setIsDragging] = useState(false);

  const isShown = (tranche: (typeof all)[number]) =>
    propertyId === null || tranche.property.id === propertyId;
  const shown = all.filter(isShown);
  const total = shown.reduce((amount, tranche) => amount + tranche.owedMinor, 0);
  const hasMatured = (tranche: (typeof all)[number]) =>
    tranche.endDay !== null && tranche.endDay <= day;
  const matured = shown.filter(hasMatured);
  const maturedMinor = matured.reduce((amount, tranche) => amount + tranche.owedMinor, 0);
  const stops = [
    ...new Set(shown.flatMap((t) => (t.endDay === null ? [] : [Math.max(0, t.endDay)]))),
  ];
  const previous = stops.filter((stop) => stop < day).at(-1);
  const next = stops.find((stop) => stop > day);
  const firstYear = Number(data.overview.date.slice(0, 4)) + 1;
  const years = Array.from(
    { length: Math.ceil(span / YEAR_DAYS) + 1 },
    (_, i) => firstYear + i,
  ).filter((year) => dayOf(`${year}-01-01`) - today < span);
  const percent = (value: number) => `${(value / span) * 100}%`;
  // The latest to mature lies at the bottom, so the bands' ends make a staircase down to the right.
  const below = (index: number) =>
    all.slice(index + 1).reduce((amount, t) => amount + (isShown(t) ? t.owedMinor : 0), 0);

  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-sm text-muted">
              Matures by{' '}
              <span className="text-ink tabular-nums">{fmt.date(dateOf(today + day))}</span>
            </p>
            <p className="font-display text-4xl sm:text-6xl">
              <RollingAmount text={wholeChf(maturedMinor, fmt)} />
            </p>
            <p className="mt-1 text-sm text-muted tabular-nums">
              {matured.length} of {shown.length} Tranches, out of {wholeChf(total, fmt)} owed today
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={previous === undefined}
              onClick={() => setDay(previous!)}
              className={`${SMALL_BUTTON_CLASS} disabled:text-faint`}
            >
              ← Previous Maturity date
            </button>
            <button
              type="button"
              disabled={next === undefined}
              onClick={() => setDay(next!)}
              className={`${SMALL_BUTTON_CLASS} disabled:text-faint`}
            >
              Next Maturity date →
            </button>
          </div>
        </div>

        <div>
          <div className="relative h-80 overflow-hidden border-b border-rule-strong has-focus-visible:outline-2 has-focus-visible:outline-accent-ink">
            {all.map((tranche, index) => (
              <motion.div
                key={tranche.id}
                initial={false}
                animate={{
                  bottom: `${total > 0 ? (below(index) / total) * 100 : 0}%`,
                  height: `${isShown(tranche) && total > 0 ? (tranche.owedMinor / total) * 100 : 0}%`,
                  opacity: hasMatured(tranche) ? 0.3 : 1,
                }}
                className="absolute left-0 overflow-hidden py-px"
                style={{
                  width:
                    tranche.endDay === null
                      ? '100%'
                      : percent(Math.max(span * 0.004, tranche.endDay)),
                }}
              >
                <div
                  className={`h-full ${tranche.endDay === null ? '' : 'rounded-r-md'} ${tranche.fill}`}
                />
              </motion.div>
            ))}
            <motion.div
              initial={false}
              animate={{ left: percent(day) }}
              transition={isDragging || isReduced ? STILL : SPRING}
              className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-accent"
            >
              <span className="absolute top-0 left-1/2 size-3 -translate-x-1/2 rounded-full bg-accent" />
            </motion.div>
            <input
              type="range"
              aria-label="Date"
              aria-valuetext={fmt.date(dateOf(today + day))}
              min={0}
              max={span}
              step={1}
              value={day}
              onPointerMove={(event) => setIsDragging(event.buttons > 0)}
              onPointerUp={() => setIsDragging(false)}
              onPointerCancel={() => setIsDragging(false)}
              onChange={(event) => setDay(Number(event.target.value))}
              className="absolute inset-0 h-full w-full cursor-ew-resize touch-pan-y appearance-none opacity-0 [&::-webkit-slider-thumb]:h-full [&::-webkit-slider-thumb]:w-px [&::-webkit-slider-thumb]:appearance-none"
            />
          </div>
          <div className="relative h-6 pt-1 text-xs text-muted tabular-nums">
            <span className="absolute left-0">Today</span>
            {years
              .filter((year) => dayOf(`${year}-01-01`) - today > span * 0.08)
              .map((year) => (
                <span
                  key={year}
                  className="absolute -translate-x-1/2"
                  style={{ left: percent(dayOf(`${year}-01-01`) - today) }}
                >
                  {year}
                </span>
              ))}
          </div>
        </div>

        <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <section>
            <h2 className={GROUP_LABEL_CLASS}>Real Estate</h2>
            <ul className="mt-2 flex flex-col gap-1">
              {properties.map((property, index) => {
                const isOn = property.id === propertyId;
                const ltv =
                  property.valueMinor > 0 ? property.owedMinor / property.valueMinor : null;
                return (
                  <li key={property.id} className="relative">
                    {isOn && (
                      <motion.span
                        layoutId="on"
                        className="absolute inset-0 rounded-md bg-accent-tint"
                      />
                    )}
                    <button
                      type="button"
                      aria-pressed={isOn}
                      onClick={() => setPropertyId(isOn ? null : property.id)}
                      className="relative grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-3 rounded-md px-2 py-2 text-left text-sm hover:bg-sunken/50"
                    >
                      <span className={`size-3 rounded-sm ${fillOf(index)}`} />
                      <span className="truncate font-medium">{property.name}</span>
                      <span
                        className={`tabular-nums ${LOAN_TO_VALUE_TONE_CLASS[loanToValueTone(ltv)]}`}
                      >
                        {ltv === null ? '—' : fmt.percent(ltv)}
                      </span>
                      <span className="col-start-2 text-xs text-muted tabular-nums">
                        Value {wholeChf(property.valueMinor, fmt)}
                      </span>
                    </button>
                    {isOn && property.isRealEstate && (
                      <Link
                        href={realEstatePath(property.id)}
                        className="relative block px-2 pb-2 pl-8 text-xs text-accent-ink hover:underline"
                      >
                        Open Real Estate →
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <section>
            <h2 className={GROUP_LABEL_CLASS}>Tranches by Maturity date</h2>
            <ul className="mt-2">
              {shown.map((tranche) => {
                const mortgage = tranche.property.mortgages.find(
                  (m) => m.id === tranche.mortgageId,
                )!;
                return (
                  <motion.li
                    key={tranche.id}
                    layout="position"
                    className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 border-t border-rule py-2.5 text-sm transition-colors ${
                      hasMatured(tranche) ? 'text-muted' : ''
                    }`}
                  >
                    <button
                      type="button"
                      disabled={tranche.endDay === null}
                      onClick={() => setDay(Math.max(0, tranche.endDay!))}
                      className="w-28 text-left tabular-nums enabled:text-accent-ink enabled:hover:underline"
                    >
                      {tranche.maturityDate === null
                        ? 'Open-ended'
                        : fmt.date(tranche.maturityDate)}
                    </button>
                    <span className="min-w-0">
                      <span className="block truncate">{tranche.name}</span>
                      <span className="block truncate text-xs text-muted">
                        <Link
                          href={mortgagePath(mortgage.id)}
                          className="hover:text-ink hover:underline"
                        >
                          {mortgage.name}
                        </Link>{' '}
                        · {rateLabel(tranche)} · {timeLeftLabel(tranche, data.overview.date)}
                      </span>
                    </span>
                    <span className="tabular-nums">{wholeChf(tranche.owedMinor, fmt)}</span>
                  </motion.li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </MotionConfig>
  );
}
