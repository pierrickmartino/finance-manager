'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import {
  CARD_CLASS,
  PAGE_TITLE_CLASS,
  SECONDARY_BUTTON_CLASS,
  SMALL_BUTTON_CLASS,
} from '@/components/surface';
import { SPRING, sumYearly, type ProtoPayment, type VariantProps } from './model';
import { Badges, RollingAmount, Segments, Tray } from './parts';
import { squarify, type Box } from './squarify';

const PER = [
  { value: 'year', label: 'Per year' },
  { value: 'month', label: 'Per month' },
  { value: 'day', label: 'Per day' },
] as const;
type Per = (typeof PER)[number]['value'];
const DIVISOR: Record<Per, number> = { year: 1, month: 12, day: 365.2425 };

/** B: size leads. The yearly cost as one surface, each payment its share; a tile opens in place. */
export function VariantB({ live, ended, dismissed, onDismiss, onRestore }: VariantProps) {
  const [per, setPer] = useState<Per>('year');
  const [cadence, setCadence] = useState('All');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const frame = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);

  const close = (key: string) => {
    setOpenKey(null);
    requestAnimationFrame(() => document.getElementById(`tile-${key}`)?.focus());
  };

  const height = width < 640 ? 680 : 560;
  const cadences = ['All', ...new Set(live.map((payment) => payment.cadence))];
  const shown = live.filter((payment) => cadence === 'All' || payment.cadence === cadence);
  const sized = shown
    .filter((payment) => (payment.yearlyMinor ?? 0) > 0)
    .sort((a, b) => b.yearlyMinor! - a.yearlyMinor!);
  const unsized = shown.filter((payment) => payment.yearlyMinor === null);
  const total = sumYearly(sized);
  const boxes = squarify(
    sized.map((payment) => payment.yearlyMinor!),
    width,
    height,
  );

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className={PAGE_TITLE_CLASS}>Recurring payments</h1>
          <p className="font-display text-5xl tracking-tight">
            <RollingAmount minor={total / DIVISOR[per]} />
          </p>
          <p className="text-sm text-muted">
            {sized.length} sized by yearly cost. Open one for its charges.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Segments
            label="Cadence"
            options={cadences.map((value) => ({ value, label: value }))}
            value={cadence}
            onChange={(value) => {
              setCadence(value);
              setOpenKey(null);
            }}
          />
          <Segments label="Cost per" options={PER} value={per} onChange={setPer} />
        </div>
      </header>

      <div ref={frame} className="relative" style={{ height }}>
        <AnimatePresence>
          {boxes.map((box, index) => {
            const payment = sized[index]!;
            return (
              <Tile
                key={payment.key}
                payment={payment}
                box={openKey === payment.key ? { x: 0, y: 0, w: width, h: height } : box}
                index={index}
                share={payment.yearlyMinor! / total}
                per={per}
                isOpen={openKey === payment.key}
                isBehind={openKey !== null && openKey !== payment.key}
                onOpen={() => setOpenKey(payment.key)}
                onClose={() => close(payment.key)}
                onDismiss={() => {
                  setOpenKey(null);
                  onDismiss(payment.key);
                }}
              />
            );
          })}
        </AnimatePresence>
      </div>

      {unsized.length > 0 && (
        <ul aria-label="Not sized" className="flex flex-wrap gap-2 text-sm">
          {unsized.map((payment) => (
            <li key={payment.key} className={`${CARD_CLASS} flex items-center gap-2 px-3 py-2`}>
              <Logo name={payment.name} logoUrl={payment.logoUrl} size="sm" />
              <Link href={payment.href} className="font-medium hover:underline">
                {payment.name}
              </Link>
              <span className="text-muted tabular-nums">{payment.lastText} · No FX rate yet</span>
              <button
                type="button"
                className={SMALL_BUTTON_CLASS}
                onClick={() => onDismiss(payment.key)}
              >
                Dismiss
              </button>
            </li>
          ))}
        </ul>
      )}
      <Tray ended={ended} dismissed={dismissed} onRestore={onRestore} />
    </section>
  );
}

interface TileProps {
  payment: ProtoPayment;
  box: Box;
  index: number;
  share: number;
  per: Per;
  isOpen: boolean;
  isBehind: boolean;
  onOpen: () => void;
  onClose: () => void;
  onDismiss: () => void;
}

const GAP = 4;

function Tile(props: TileProps) {
  const { payment, box, index, share, per, isOpen, isBehind, onOpen } = props;
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  const w = Math.max(0, box.w - GAP);
  const h = Math.max(0, box.h - GAP);
  const isRoomy = w > 215 && h > 92;
  const hasName = w > 84 && h > 44;
  const cost = fmt.amount(Math.round(payment.yearlyMinor! / DIVISOR[per]), {
    currency: 'CHF',
    isWhole: per !== 'day',
  });
  const needsAttention = payment.badges.some((badge) => badge.tone === 'warning');
  return (
    <motion.div
      className={`absolute overflow-hidden rounded-xl border ${needsAttention ? 'border-warning-rule' : 'border-rule'} ${isOpen ? 'z-10' : ''}`}
      style={{
        // Neutral, a little lighter the larger its share.
        backgroundColor: isOpen
          ? 'var(--color-surface)'
          : `color-mix(in oklab, var(--color-ink-soft) ${3 + share * 38}%, var(--color-surface))`,
      }}
      initial={{ left: box.x, top: box.y, width: w, height: h, opacity: 0, scale: 0.9 }}
      animate={{
        left: box.x,
        top: box.y,
        width: w,
        height: h,
        opacity: isBehind ? 0 : 1,
        scale: 1,
      }}
      exit={{ opacity: 0, scale: 0.85 }}
      transition={
        isReduced ? { duration: 0 } : { ...SPRING, delay: isOpen || isBehind ? 0 : index * 0.012 }
      }
      inert={isBehind}
    >
      {isOpen ? (
        <TileDetail {...props} cost={cost} />
      ) : (
        <button
          id={`tile-${payment.key}`}
          type="button"
          onClick={onOpen}
          title={`${payment.name}, ${cost}`}
          aria-label={`${payment.name}, ${cost} per ${per}, ${fmt.percent(share)}`}
          className="group flex h-full w-full flex-col items-start justify-between gap-1 text-left hover:bg-ink/5"
          style={{ padding: hasName ? 10 : 4 }}
        >
          <span className="flex w-full min-w-0 items-center gap-2">
            {(isRoomy || !hasName) && w > 34 && h > 34 && (
              <Logo name={payment.name} logoUrl={payment.logoUrl} size="sm" />
            )}
            {hasName && <span className="truncate text-sm font-medium">{payment.name}</span>}
          </span>
          {isRoomy && (
            <span className="flex flex-wrap gap-1">
              <Badges payment={payment} />
            </span>
          )}
          {hasName && (
            <span className="flex w-full items-baseline justify-between gap-2 tabular-nums">
              <span
                className="truncate font-display tracking-tight transition-transform duration-300 group-hover:translate-x-0.5 motion-reduce:transition-none"
                style={{ fontSize: Math.min(44, Math.max(14, w / 9)) }}
              >
                {cost}
              </span>
              {isRoomy && <span className="text-xs text-muted">{fmt.percent(share)}</span>}
            </span>
          )}
        </button>
      )}
    </motion.div>
  );
}

const MAX_BARS = 24;

function TileDetail({
  payment,
  share,
  per,
  cost,
  onClose,
  onDismiss,
}: TileProps & { cost: string }) {
  const fmt = useFormatter();
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus({ preventScroll: true }), []);
  const charges = payment.charges.slice(-MAX_BARS);
  const largest = Math.max(...charges.map((charge) => charge.amountMinor));
  const next = charges.at(-1)!;
  const facts = [
    ['Share', fmt.percent(share)],
    ['Cadence', payment.cadence],
    ['Expected', payment.whenText.replace('Next ', '')],
    ['Worked out', payment.working],
  ];
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.12 }}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
      className="flex h-full flex-col gap-4 overflow-y-auto p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        <Logo name={payment.name} logoUrl={payment.logoUrl} />
        <h2 className="font-display text-xl tracking-tight">{payment.name}</h2>
        <Badges payment={payment} />
        <button
          ref={back}
          type="button"
          onClick={onClose}
          className={`${SMALL_BUTTON_CLASS} ml-auto`}
        >
          Close
        </button>
      </div>
      <p className="font-display text-4xl tracking-tight tabular-nums sm:text-6xl">
        {cost} <span className="text-base text-muted">a {per}</span>
      </p>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 border-y border-rule py-3 text-sm sm:flex sm:flex-wrap sm:gap-x-10">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <ol aria-label="Charges" className="flex min-h-32 flex-1 items-end gap-1.5">
        {charges.map((charge, index) => {
          const isRise = index > 0 && charge.amountMinor > charges[index - 1]!.amountMinor;
          return (
            <li
              key={charge.key}
              title={`${charge.dateText}: ${charge.text}`}
              className="group/bar relative flex h-full max-w-16 flex-1 flex-col justify-end"
            >
              <span className="sr-only">
                {charge.dateText}: {charge.text}
              </span>
              <motion.span
                aria-hidden
                className={`block origin-bottom rounded-t-sm group-hover/bar:bg-ink ${isRise ? 'bg-warning' : 'bg-ink-soft/70'}`}
                style={{ height: `${(charge.amountMinor / largest) * 88}%` }}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ ...SPRING, delay: 0.15 + index * 0.03 }}
              />
            </li>
          );
        })}
        <li
          className="max-w-16 flex-1 rounded-t-sm border border-b-0 border-dashed border-rule-strong"
          style={{ height: `${(next.amountMinor / largest) * 88}%` }}
        >
          <span className="sr-only">{payment.whenText}</span>
        </li>
      </ol>
      <p className="flex justify-between text-xs text-muted tabular-nums">
        <span>
          {charges[0]!.dateText}: {charges[0]!.text}
        </span>
        <span>
          Last {next.dateText}: {next.text}
        </span>
      </p>
      <div className="flex gap-2">
        <Link href={payment.href} className={SECONDARY_BUTTON_CLASS}>
          See its {payment.charges.length} charges
        </Link>
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={onDismiss}>
          Dismiss
        </button>
      </div>
    </motion.div>
  );
}
