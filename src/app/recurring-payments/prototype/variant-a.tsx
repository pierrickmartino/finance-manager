'use client';

import { animate, AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { CARD_CLASS, GHOST_BUTTON_CLASS, PAGE_TITLE_CLASS } from '@/components/surface';
import {
  dayNumber,
  isoOfDay,
  SPRING,
  sumYearly,
  type ProtoPayment,
  type VariantProps,
} from './model';
import { Badges, RollingAmount, Tray } from './parts';

const PAST_DAYS = 62;
const FUTURE_DAYS = 365;
const OPENING_DAYS = 90;
const NEAR_DAYS = 5;
const ROW_CLASS =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 lg:grid-cols-[15rem_minmax(0,1fr)_7.5rem]';
const PLOT_CLASS = 'col-span-2 row-start-2 lg:col-span-1 lg:col-start-2 lg:row-start-1';

const chargeChf = (payment: ProtoPayment) => (payment.yearlyMinor ?? 0) / payment.perYear;

/** A: time leads. Every expected charge on one 12-month axis; drag to see what falls due by when. */
export function VariantA({ today, live, ended, dismissed, onDismiss, onRestore }: VariantProps) {
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  const now = dayNumber(today);
  const first = now - PAST_DAYS;
  const span = PAST_DAYS + FUTURE_DAYS;
  const [cursor, setCursor] = useState(now);
  const sweep = useRef<{ stop: () => void } | null>(null);
  const at = (day: number) => `${((day - first) / span) * 100}%`;

  // On arrival the playhead sweeps from today, so it shows it moves.
  useEffect(() => {
    sweep.current = animate(now, now + OPENING_DAYS, {
      duration: isReduced ? 0 : 1.4,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: setCursor,
    });
    return () => sweep.current?.stop();
  }, [now, isReduced]);

  const moveTo = (day: number) => {
    sweep.current?.stop();
    setCursor(Math.min(now + FUTURE_DAYS, Math.max(now, day)));
  };
  const scrub = (event: PointerEvent<HTMLElement>) => {
    if (event.type === 'pointermove' && event.buttons === 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    if (event.type === 'pointerdown') event.currentTarget.setPointerCapture(event.pointerId);
    moveTo(first + ((event.clientX - box.left) / box.width) * span);
  };

  const upcoming = live.flatMap((payment) =>
    payment.expected
      .map((date) => ({ day: dayNumber(date), minor: chargeChf(payment) }))
      .filter(({ day }) => day >= now),
  );
  const due = upcoming.filter(({ day }) => day <= cursor + 0.01);
  const months = Array.from({ length: 13 }, (_, i) => {
    const date = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + i);
    const start = date.getTime() / 86_400_000;
    date.setUTCMonth(date.getUTCMonth() + 1);
    const end = date.getTime() / 86_400_000;
    const total = upcoming
      .filter(({ day }) => day >= start && day < end)
      .reduce((sum, { minor }) => sum + minor, 0);
    return {
      start: Math.max(start, now),
      end: Math.min(end, now + FUTURE_DAYS + 1),
      total,
      name: fmt.period(isoOfDay(start).slice(0, 7)).slice(0, 3),
    };
  }).filter((month) => month.end > month.start);
  const heaviest = Math.max(1, ...months.map((month) => month.total));
  const largest = Math.max(1, ...live.map(chargeChf));
  const cursorDate = fmt.date(isoOfDay(cursor));

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div className="flex flex-col gap-1">
          <h1 className={PAGE_TITLE_CLASS}>Recurring payments</h1>
          <p className="text-sm text-muted">
            Expected from past charges. Drag across the months to see what falls due by then.
          </p>
        </div>
        <dl className="flex gap-6 sm:gap-10">
          <div>
            <dt className="text-sm text-muted">
              Expected by <span className="text-accent-ink tabular-nums">{cursorDate}</span>
            </dt>
            <dd className="font-display text-3xl sm:text-4xl tracking-tight">
              <RollingAmount minor={due.reduce((sum, { minor }) => sum + minor, 0)} />
            </dd>
            <dd className="text-xs text-muted tabular-nums">
              {due.length} of {upcoming.length} charges in 12 months
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Yearly cost</dt>
            <dd className="font-display text-3xl sm:text-4xl tracking-tight text-ink-soft">
              <RollingAmount minor={sumYearly(live)} />
            </dd>
          </div>
        </dl>
      </header>

      <div className={`${CARD_CLASS} overflow-clip`}>
        <div className={`${ROW_CLASS} border-b border-rule pt-3`}>
          <span className="hidden text-xs text-muted lg:block">Each month, CHF</span>
          <div
            className={`${PLOT_CLASS} relative h-28 rounded-md has-focus-visible:outline-2 has-focus-visible:outline-accent-ink cursor-ew-resize touch-pan-y select-none`}
            onPointerDown={scrub}
            onPointerMove={scrub}
          >
            {months.map((month, index) => {
              const passed = Math.min(
                1,
                Math.max(0, (cursor - month.start) / (month.end - month.start)),
              );
              return (
                <div
                  key={month.start}
                  className="absolute inset-y-0 flex flex-col justify-end px-px"
                  style={{
                    left: at(month.start),
                    width: `${((month.end - month.start) / span) * 100}%`,
                  }}
                >
                  <span className="mb-1 hidden text-center text-xs text-muted tabular-nums sm:block">
                    {month.end - month.start >= 14 &&
                      fmt.amount(Math.round(month.total), { isWhole: true })}
                  </span>
                  <motion.div
                    className="relative origin-bottom overflow-hidden rounded-t-sm bg-rule"
                    style={{ height: `${(month.total / heaviest) * 58}%` }}
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ ...SPRING, delay: index * 0.035 }}
                  >
                    <div
                      className="absolute inset-y-0 left-0 bg-ink-soft"
                      style={{ width: `${passed * 100}%` }}
                    />
                  </motion.div>
                  <span className="py-1 text-center text-xs text-muted">
                    {month.end - month.start < 14 ? '\u00a0' : month.name}
                  </span>
                </div>
              );
            })}
            <Playhead left={at(cursor)} hasHandle />
            <input
              type="range"
              aria-label="Expected by"
              aria-valuetext={cursorDate}
              min={now}
              max={now + FUTURE_DAYS}
              value={Math.round(cursor)}
              onChange={(event) => moveTo(Number(event.target.value))}
              className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
            />
          </div>
          <span className="hidden text-right text-xs text-muted lg:block">A year</span>
        </div>

        <ul aria-label="Recurring payments">
          <AnimatePresence initial={false}>
            {live.map((payment, row) => (
              <motion.li
                key={payment.key}
                exit={{ opacity: 0, height: 0 }}
                transition={SPRING}
                className={`${ROW_CLASS} group border-b border-rule last:border-b-0 hover:bg-sunken/50`}
              >
                <div className="flex min-w-0 items-center gap-2.5 py-1.5">
                  <Logo name={payment.name} logoUrl={payment.logoUrl} size="sm" />
                  <div className="min-w-0">
                    <Link
                      href={payment.href}
                      className="block truncate text-sm font-medium hover:underline"
                    >
                      {payment.name}
                    </Link>
                    <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted tabular-nums">
                      {!payment.badges.some((badge) => badge.label.startsWith('Up from')) &&
                        payment.lastText}
                      <Badges payment={payment} />
                    </p>
                  </div>
                </div>
                <div
                  className={`${PLOT_CLASS} relative h-9 cursor-ew-resize touch-pan-y self-stretch select-none lg:h-auto`}
                  onPointerDown={scrub}
                  onPointerMove={scrub}
                >
                  <div className="absolute inset-x-0 top-1/2 border-t border-rule" />
                  <div
                    className="absolute inset-y-0 border-l border-dashed border-rule-strong"
                    style={{ left: at(now) }}
                  />
                  <Marks
                    payment={payment}
                    row={row}
                    now={now}
                    first={first}
                    cursor={cursor}
                    at={at}
                    size={7 + 11 * Math.sqrt(chargeChf(payment) / largest)}
                  />
                  <Playhead left={at(cursor)} />
                </div>
                <div className="relative text-right text-sm tabular-nums">
                  <span className="group-focus-within:opacity-0 group-hover:opacity-0 pointer-coarse:opacity-100">
                    {payment.yearlyMinor === null ? (
                      <span className="text-muted">No FX rate yet</span>
                    ) : (
                      fmt.amount(payment.yearlyMinor, { currency: 'CHF', isWhole: true })
                    )}
                  </span>
                  <button
                    type="button"
                    aria-label={`Dismiss ${payment.name}`}
                    onClick={() => onDismiss(payment.key)}
                    className={`${GHOST_BUTTON_CLASS} absolute top-1/2 right-0 -translate-y-1/2 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:static pointer-coarse:ml-auto pointer-coarse:block pointer-coarse:translate-y-0 pointer-coarse:opacity-100`}
                  >
                    Dismiss
                  </button>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        <span>● charged</span>
        <span>○ expected</span>
        <span className="text-warning">◆ Missed</span>
        <span className="text-info">◆ Not yet imported</span>
        <span>Larger is a larger charge.</span>
        {live.some((payment) => payment.yearlyMinor === null) && (
          <span>Amounts leave out payments with no FX rate yet.</span>
        )}
      </p>
      <Tray ended={ended} dismissed={dismissed} onRestore={onRestore} />
    </section>
  );
}

function Playhead({ left, hasHandle = false }: { left: string; hasHandle?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-y-0 w-px bg-accent" style={{ left }}>
      {hasHandle && (
        <span className="absolute -top-1 left-1/2 h-4 w-2.5 -translate-x-1/2 rounded-sm bg-accent" />
      )}
    </div>
  );
}

interface MarksProps {
  payment: ProtoPayment;
  row: number;
  now: number;
  first: number;
  cursor: number;
  size: number;
  at: (day: number) => string;
}

/** A payment's charges and expected dates; the one under the playhead swells and says its amount. */
function Marks({ payment, row, now, first, cursor, size, at }: MarksProps) {
  const booked = payment.charges
    .map((charge) => dayNumber(charge.date))
    .filter((day) => day >= first);
  const expected = payment.expected.map(dayNumber).filter((day) => day >= first);
  const nearest = expected
    .filter((day) => day >= now && Math.abs(day - cursor) <= NEAR_DAYS)
    .sort((a, b) => Math.abs(a - cursor) - Math.abs(b - cursor))[0];
  const overdueClass =
    payment.state === 'not_yet_imported'
      ? 'border-info bg-info-tint'
      : 'border-warning bg-warning-tint';
  const toneOf = (day: number) => {
    if (day < now)
      return `${payment.state === 'active' ? 'rounded-full border-rule-strong bg-surface' : `rotate-45 ${overdueClass}`}`;
    return `rounded-full ${day <= cursor + 0.01 ? 'border-ink bg-ink' : 'border-rule-strong bg-surface'}`;
  };
  return (
    <>
      {booked.map((day) => (
        <span
          key={`b${day}`}
          className="absolute top-1/2 -translate-1/2 rounded-full bg-faint"
          style={{ left: at(day), width: size, height: size }}
        />
      ))}
      {expected.map((day) => (
        <motion.span
          key={`e${day}`}
          className="absolute top-1/2"
          style={{ left: at(day) }}
          initial={{ scale: 0 }}
          animate={{ scale: day === nearest ? 1.45 : 1 }}
          transition={{
            ...SPRING,
            stiffness: 420,
            damping: 24,
            delay: day === nearest ? 0 : row * 0.015,
          }}
        >
          <span
            className={`absolute block -translate-1/2 border-[1.5px] transition-colors duration-200 ${toneOf(day)}`}
            style={{ width: size, height: size }}
          />
        </motion.span>
      ))}
      <AnimatePresence>
        {nearest !== undefined && (
          <motion.span
            key={nearest}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className={`pointer-events-none absolute top-1/2 z-10 -mt-2.5 rounded-md bg-surface px-1.5 text-xs leading-5 font-medium whitespace-nowrap text-ink tabular-nums ${nearest - now > FUTURE_DAYS * 0.75 ? '-translate-x-full -ml-4' : 'ml-4'}`}
            style={{ left: at(nearest) }}
          >
            {payment.lastText}
          </motion.span>
        )}
      </AnimatePresence>
    </>
  );
}
