'use client';

import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { Icon } from '@/components/app-shell/icon';
import { Logo } from '@/components/logo';
import { PAGE_TITLE_CLASS, SMALL_BUTTON_CLASS } from '@/components/surface';
import { SPRING, sumYearly, type ProtoPayment, type VariantProps } from './model';
import { Badges, RollingAmount, Segments, Tray } from './parts';

const SORTS = [
  { value: 'cost', label: 'Yearly cost' },
  { value: 'next', label: 'Next expected' },
  { value: 'name', label: 'Payee' },
] as const;
type Sort = (typeof SORTS)[number]['value'];

const COMPARE: Record<Sort, (a: ProtoPayment, b: ProtoPayment) => number> = {
  cost: (a, b) => (b.yearlyMinor ?? -1) - (a.yearlyMinor ?? -1),
  next: (a, b) => a.nextDate.localeCompare(b.nextDate),
  name: (a, b) => a.name.localeCompare(b.name),
};

const without = (keys: readonly string[], key: string) => keys.filter((other) => other !== key);

/** C: the decision leads. Leave payments out and the total, held in view, says what is left. */
export function VariantC({ live, ended, dismissed, onDismiss, onRestore }: VariantProps) {
  const fmt = useFormatter();
  const [sort, setSort] = useState<Sort>('cost');
  const [offKeys, setOffKeys] = useState<readonly string[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  const isOn = (payment: ProtoPayment) => !offKeys.includes(payment.key);
  const kept = live.filter(isOn);
  const off = live.filter((payment) => !isOn(payment));
  const total = sumYearly(kept);
  const hovered = live.find((payment) => payment.key === hoverKey);
  const byCost = [...live].sort(COMPARE.cost).filter((payment) => payment.yearlyMinor);

  return (
    <section className="flex flex-col gap-4">
      <h1 className={PAGE_TITLE_CLASS}>Recurring payments</h1>
      <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <aside className="sticky top-12 z-10 flex h-fit flex-col gap-2 border-b lg:gap-4 border-rule bg-paper py-3 lg:top-6 lg:border-0 lg:py-0">
          <div>
            <p className="text-sm text-muted">
              {off.length === 0
                ? 'Yearly cost'
                : `What if: without ${off.length} of ${live.length}`}
            </p>
            <p className="font-display text-4xl tracking-tight sm:text-7xl">
              <RollingAmount minor={total} />
            </p>
            <p className="hidden text-sm text-muted tabular-nums sm:block">
              {fmt.amount(Math.round(total / 12), { currency: 'CHF', isWhole: true })} a month ·{' '}
              {fmt.amount(Math.round(total / 365.2425), { currency: 'CHF' })} a day
            </p>
          </div>

          <div
            aria-hidden
            className="flex h-3 gap-px sm:h-10 sm:gap-0.5"
            onPointerLeave={() => setHoverKey(null)}
          >
            {byCost.map((payment) => {
              const isDim = hovered !== undefined && hovered.key !== payment.key;
              return (
                <motion.span
                  key={payment.key}
                  className={`h-full min-w-0 rounded-sm transition-colors duration-200 ${hovered?.key === payment.key ? 'bg-accent' : 'bg-ink-soft'}`}
                  initial={{ flexGrow: 0, opacity: 0 }}
                  animate={{
                    flexGrow: isOn(payment) ? payment.yearlyMinor! : 0,
                    opacity: isDim ? 0.35 : 0.85,
                  }}
                  transition={SPRING}
                  onPointerEnter={() => setHoverKey(payment.key)}
                />
              );
            })}
          </div>
          <p className="hidden min-h-5 text-sm text-ink-soft tabular-nums lg:block">
            {hovered?.yearlyMinor && isOn(hovered)
              ? `${hovered.name}: ${fmt.percent(hovered.yearlyMinor / total)} of what is left in`
              : ''}
          </p>

          <AnimatePresence initial={false}>
            {off.length > 0 && (
              <motion.div
                role="status"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={SPRING}
                className="overflow-hidden"
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule pt-3 text-sm">
                  <p>
                    <span className="font-medium tabular-nums">
                      {fmt.amount(-sumYearly(off), { currency: 'CHF', isWhole: true })}
                    </span>{' '}
                    a year. <span className="text-muted">Nothing is cancelled or saved.</span>
                  </p>
                  <button
                    type="button"
                    className={SMALL_BUTTON_CLASS}
                    onClick={() => setOffKeys([])}
                  >
                    Put all back
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </aside>

        <div className="flex min-w-0 flex-col gap-2">
          <Segments label="Order" options={SORTS} value={sort} onChange={setSort} />
          <ul aria-label="Recurring payments">
            <AnimatePresence initial={false}>
              {[...live].sort(COMPARE[sort]).map((payment) => (
                <Row
                  key={payment.key}
                  payment={payment}
                  isOn={isOn(payment)}
                  isOpen={openKey === payment.key}
                  onHover={setHoverKey}
                  onToggle={() =>
                    setOffKeys((keys) =>
                      keys.includes(payment.key)
                        ? without(keys, payment.key)
                        : [...keys, payment.key],
                    )
                  }
                  onOpen={() => setOpenKey(openKey === payment.key ? null : payment.key)}
                  onDismiss={() => {
                    setOffKeys((keys) => without(keys, payment.key));
                    onDismiss(payment.key);
                  }}
                />
              ))}
            </AnimatePresence>
          </ul>
        </div>
      </div>
      <Tray ended={ended} dismissed={dismissed} onRestore={onRestore} />
    </section>
  );
}

interface RowProps {
  payment: ProtoPayment;
  isOn: boolean;
  isOpen: boolean;
  onHover: (key: string | null) => void;
  onToggle: () => void;
  onOpen: () => void;
  onDismiss: () => void;
}

function Row({ payment, isOn, isOpen, onHover, onToggle, onOpen, onDismiss }: RowProps) {
  const fmt = useFormatter();
  return (
    <motion.li
      layout="position"
      exit={{ opacity: 0, x: 40 }}
      transition={SPRING}
      onPointerEnter={() => onHover(payment.key)}
      onPointerLeave={() => onHover(null)}
      className="border-b border-rule"
    >
      <div className="flex items-center gap-3 py-2.5 sm:gap-4">
        <button
          type="button"
          role="switch"
          aria-checked={isOn}
          aria-label={`Count ${payment.name}`}
          onClick={onToggle}
          className={`touch-target relative flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${isOn ? 'justify-end bg-accent-ink' : 'justify-start bg-rule-strong'}`}
        >
          <motion.span
            layout
            transition={{ ...SPRING, stiffness: 600 }}
            className={`size-4 rounded-full ${isOn ? 'bg-paper' : 'bg-ink'}`}
          />
        </button>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onOpen}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left"
        >
          <Logo name={payment.name} logoUrl={payment.logoUrl} />
          <span className="min-w-0 flex-1">
            <span
              className={`relative inline-block max-w-full truncate align-bottom font-display text-xl tracking-tight transition-colors ${isOn ? 'text-ink' : 'text-muted'}`}
            >
              {payment.name}
              <motion.span
                aria-hidden
                className="absolute inset-x-0 top-[55%] h-px origin-left bg-muted"
                initial={false}
                animate={{ scaleX: isOn ? 0 : 1 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              />
            </span>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              {payment.cadence} · {payment.whenText}
              <Badges payment={payment} />
            </span>
          </span>
          <span
            className={`text-right font-display text-lg tracking-tight tabular-nums transition-colors sm:text-xl ${isOn ? 'text-ink' : 'text-muted'}`}
          >
            {payment.yearlyMinor === null ? (
              <span className="text-sm text-muted">No FX rate yet</span>
            ) : (
              fmt.amount(payment.yearlyMinor, { currency: 'CHF', isWhole: true })
            )}
          </span>
          <motion.span animate={{ rotate: isOpen ? 180 : 0 }} className="text-muted">
            <Icon name="chevronDown" />
          </motion.span>
        </button>
      </div>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-3 pb-4 text-sm sm:pl-24">
              <p className="text-muted tabular-nums">{payment.working} a year</p>
              <ol className="grid grid-cols-2 gap-x-6 gap-y-1 tabular-nums sm:grid-cols-3">
                {payment.charges
                  .slice(-6)
                  .reverse()
                  .map((charge, index) => (
                    <motion.li
                      key={charge.key}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.04 * index }}
                      className="flex justify-between gap-2"
                    >
                      <span className="text-muted">{charge.dateText}</span>
                      <span>{charge.text}</span>
                    </motion.li>
                  ))}
              </ol>
              <div className="flex gap-2">
                <Link href={payment.href} className={SMALL_BUTTON_CLASS}>
                  See its {payment.charges.length} charges
                </Link>
                <button type="button" className={SMALL_BUTTON_CLASS} onClick={onDismiss}>
                  Dismiss
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}
