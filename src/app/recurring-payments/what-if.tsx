'use client';

import { Toolbar } from '@/components/toolbar';
import { TotalAmount } from '@/components/total-amount';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import {
  SEGMENTED_CONTROL_CLASS,
  SMALL_BUTTON_CLASS,
  HEADLINE_AMOUNT_CLASS,
  FIGURE_LABEL_CLASS,
} from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import {
  inOrder,
  PAYMENT_ORDERS,
  togglePayment,
  whatIfOf,
  type PaymentOrder,
  type WhatIf,
} from '@/lib/recurring-payments/what-if';
import { plural } from '@/lib/reporting/drill-summary';
import { PaymentRow } from './payment-row';
import type { PaymentRowData } from './view';

const MONTHS_PER_YEAR = 12;
const DAYS_PER_YEAR = 365.2425;
const SPRING = { type: 'spring', stiffness: 260, damping: 32 } as const;
const STILL = { duration: 0 } as const;

const ORDER_LABELS: Record<PaymentOrder, string> = {
  cost: 'Yearly cost',
  next: 'Next expected',
  payee: 'Payee',
};

/**
 * The yearly cost beside the Recurring payments it sums (ADR-0050). Leaving payments out with
 * their switches shows what the year would cost without them; it is held here only, never saved.
 */
export function WhatIfPayments({ payments }: { payments: readonly PaymentRowData[] }) {
  const isReduced = useReducedMotion();
  const [order, setOrder] = useState<PaymentOrder>('cost');
  const [leftOutKeys, setLeftOutKeys] = useState<readonly string[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [pointedKey, setPointedKey] = useState<string | null>(null);
  const isCounted = (payment: PaymentRowData) => !leftOutKeys.includes(payment.key);
  const pointed = payments.find((payment) => payment.key === pointedKey && isCounted(payment));

  return (
    // Every movement below takes this transition, so reduced motion stills them all, sizes included.
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <div className="grid gap-x-12 gap-y-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <YearlyCost
          whatIf={whatIfOf(payments, leftOutKeys)}
          count={payments.length}
          onPutBack={() => setLeftOutKeys([])}
        >
          <ShareBar
            payments={payments}
            isCounted={isCounted}
            pointed={pointed}
            onPoint={setPointedKey}
          />
        </YearlyCost>
        {payments.length > 0 && (
          <div className="flex min-w-0 flex-col gap-1">
            <Toolbar end={<OrderControl order={order} onChange={setOrder} />} />
            <ul aria-label="Recurring payments">
              <AnimatePresence initial={false}>
                {inOrder(payments, order).map((payment) => (
                  <PaymentRow
                    key={payment.key}
                    payment={payment}
                    isCounted={isCounted(payment)}
                    isOpen={openKey === payment.key}
                    onPoint={setPointedKey}
                    onToggleCounted={() =>
                      setLeftOutKeys((keys) => togglePayment(keys, payment.key))
                    }
                    onToggleOpen={() => setOpenKey(openKey === payment.key ? null : payment.key)}
                  />
                ))}
              </AnimatePresence>
            </ul>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}

interface YearlyCostProps {
  whatIf: WhatIf;
  /** How many payments are listed. */
  count: number;
  onPutBack: () => void;
  children: ReactNode;
}

/** The total, held in view beside the list, or above it below `xl`. */
function YearlyCost({ whatIf, count, onPutBack, children }: YearlyCostProps) {
  const fmt = useFormatter();
  const chf = (minor: number) =>
    fmt.amount(Math.round(minor), { currency: BASE_CURRENCY, isWhole: true });
  const { totalMinor, leftOut, leftOutMinor } = whatIf;
  const isWhatIf = leftOut > 0;
  return (
    <section
      aria-label="Yearly cost"
      className="sticky top-(--bar-height) z-10 flex h-fit flex-col gap-2 border-b border-rule bg-paper py-3 xl:top-[calc(var(--bar-height)+1.5rem)] xl:gap-4 xl:border-0 xl:py-0"
    >
      <div>
        <p className={FIGURE_LABEL_CLASS}>
          {isWhatIf ? `Yearly cost without ${leftOut} of ${count}` : 'Yearly cost'}
        </p>
        <p className={HEADLINE_AMOUNT_CLASS}>
          <TotalAmount minor={Math.round(totalMinor)} fmt={fmt} isRolling />
        </p>
        <p className="text-sm text-muted tabular-nums">
          {plural(count, 'Recurring payment')}
          <span className="hidden sm:inline">
            {' '}
            · {chf(totalMinor / MONTHS_PER_YEAR)} a month · {chf(totalMinor / DAYS_PER_YEAR)} a day
          </span>
        </p>
      </div>
      {children}
      <p role="status" className="sr-only">
        {isWhatIf ? `${chf(totalMinor)} a year without ${leftOut} of ${count}` : ''}
      </p>
      <AnimatePresence initial={false}>
        {isWhatIf && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule pt-2 pb-1 text-sm">
              <p>
                <span className="font-medium tabular-nums">{chf(-leftOutMinor)}</span> a year.{' '}
                <span className="text-muted">Nothing is cancelled or saved.</span>
              </p>
              <button type="button" className={SMALL_BUTTON_CLASS} onClick={onPutBack}>
                Put all back
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

interface ShareBarProps {
  payments: readonly PaymentRowData[];
  isCounted: (payment: PaymentRowData) => boolean;
  /** The counted payment under the pointer or focus, in the accent. */
  pointed: PaymentRowData | undefined;
  onPoint: (key: string | null) => void;
}

/** Each payment's share of the total; decorative, as every row says its yearly cost. */
function ShareBar({ payments, isCounted, pointed, onPoint }: ShareBarProps) {
  const sized = inOrder(payments, 'cost').filter((payment) => payment.yearlyMinor);
  return (
    <div aria-hidden className="flex flex-col gap-2">
      <div
        className="flex h-3 gap-px sm:h-10 sm:gap-px"
        onPointerLeave={() => onPoint(null)}
        data-testid="share-bar"
      >
        {sized.map((payment) => (
          <motion.span
            key={payment.key}
            initial={false}
            animate={{ flexGrow: isCounted(payment) ? payment.yearlyMinor! : 0 }}
            onPointerEnter={() => onPoint(payment.key)}
            className={`h-full min-w-0 basis-0 rounded-sm transition-colors duration-200 ${barTone(payment, pointed)}`}
          />
        ))}
      </div>
      <p className="hidden min-h-5 truncate text-sm text-ink-soft lg:block">
        {pointed && <PointedShare pointed={pointed} counted={payments.filter(isCounted)} />}
      </p>
    </div>
  );
}

function barTone(payment: PaymentRowData, pointed: PaymentRowData | undefined): string {
  if (!pointed) return 'bg-ink-soft';
  return pointed.key === payment.key ? 'bg-accent' : 'bg-rule-strong';
}

interface PointedShareProps {
  pointed: PaymentRowData;
  counted: readonly PaymentRowData[];
}

function PointedShare({ pointed, counted }: PointedShareProps) {
  const fmt = useFormatter();
  const { totalMinor } = whatIfOf(counted, []);
  if (!pointed.yearlyMinor || totalMinor === 0) return pointed.name;
  return `${pointed.name}: ${fmt.percent(pointed.yearlyMinor / totalMinor)} of the yearly cost`;
}

interface OrderControlProps {
  order: PaymentOrder;
  onChange: (order: PaymentOrder) => void;
}

/** The list's order, its `ink` segment sliding to the choice. */
function OrderControl({ order, onChange }: OrderControlProps) {
  return (
    <div role="group" aria-label="Order" className={`${SEGMENTED_CONTROL_CLASS} w-fit`}>
      {PAYMENT_ORDERS.map((value) => {
        const isOn = value === order;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={isOn}
            onClick={() => onChange(value)}
            className={`touch-target relative inline-flex min-h-5.5 items-center rounded-sm px-2 text-xs font-medium whitespace-nowrap ${isOn ? 'text-on-ink' : 'text-ink-soft hover:text-ink'}`}
          >
            {isOn && (
              <motion.span
                layoutId="recurring-payments-order"
                className="absolute inset-0 rounded-sm bg-ink"
              />
            )}
            <span className="relative">{ORDER_LABELS[value]}</span>
          </button>
        );
      })}
    </div>
  );
}
