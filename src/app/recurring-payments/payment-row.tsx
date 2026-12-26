'use client';

import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useId } from 'react';
import { ActionForm } from '@/components/action-form';
import { Icon } from '@/components/app-shell/icon';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { BADGE_CLASS, SMALL_BUTTON_CLASS } from '@/components/surface';
import { TotalAmount } from '@/components/total-amount';
import { dismissRecurringPaymentAction } from './actions';
import type { PaymentRowData } from './view';

interface PaymentRowProps {
  payment: PaymentRowData;
  /** Whether it counts in the total; false while it is left out. */
  isCounted: boolean;
  isOpen: boolean;
  /** Its key as the pointer or focus enters, null as it leaves. */
  onPoint: (key: string | null) => void;
  onToggleCounted: () => void;
  onToggleOpen: () => void;
}

/** One Recurring payment: its switch, what it costs, and, opened, its latest charges. */
export function PaymentRow(props: PaymentRowProps) {
  const { payment, isCounted, isOpen, onPoint, onToggleCounted, onToggleOpen } = props;
  const detailId = useId();
  return (
    <motion.li
      layout="position"
      exit={{ opacity: 0, x: 40 }}
      onPointerEnter={() => onPoint(payment.key)}
      onPointerLeave={() => onPoint(null)}
      onFocus={() => onPoint(payment.key)}
      onBlur={() => onPoint(null)}
      className="border-b border-rule"
    >
      <div className="flex items-center gap-3 py-2.5 sm:gap-4">
        {payment.yearlyMinor === null ? (
          // With no yearly cost there is nothing to leave out.
          <span className="w-9 shrink-0" />
        ) : (
          <CountSwitch name={payment.name} isOn={isCounted} onToggle={onToggleCounted} />
        )}
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={detailId}
          onClick={onToggleOpen}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left"
        >
          <Logo name={payment.name} logoUrl={payment.logoUrl} />
          <span className="min-w-0 flex-1">
            <PayeeName name={payment.name} isCounted={isCounted} />
            <span className="block text-xs text-muted">
              {payment.cadence} · {payment.nextText}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <YearlyAmount payment={payment} isCounted={isCounted} />
            <span className="ml-auto block max-w-34 text-xs text-muted tabular-nums sm:max-w-none">
              {payment.working}
            </span>
          </span>
          <motion.span
            initial={false}
            animate={{ rotate: isOpen ? 180 : 0 }}
            className="shrink-0 text-muted"
          >
            <Icon name="chevronDown" />
          </motion.span>
        </button>
      </div>
      {payment.badges.length > 0 && (
        <ul aria-label="Flags" className="-mt-1 flex flex-wrap gap-1.5 pb-2.5 pl-23 sm:pl-24">
          {payment.badges.map((badge) => (
            <li key={badge.label} className={BADGE_CLASS[badge.tone]}>
              {badge.label}
            </li>
          ))}
        </ul>
      )}
      <div id={detailId}>
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <PaymentDetail payment={payment} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.li>
  );
}

interface CountSwitchProps {
  name: string;
  isOn: boolean;
  onToggle: () => void;
}

function CountSwitch({ name, isOn, onToggle }: CountSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={`Count ${name}`}
      title={isOn ? 'Leave out of the yearly cost' : 'Put back in the yearly cost'}
      onClick={onToggle}
      className={`touch-target relative flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${isOn ? 'bg-accent-ink' : 'bg-rule-strong'}`}
    >
      <motion.span
        initial={false}
        animate={{ x: isOn ? 16 : 0 }}
        className={`size-4 rounded-full ${isOn ? 'bg-paper' : 'bg-ink'}`}
      />
    </button>
  );
}

/** The Payee's name, a line drawn through it while the payment is left out. */
function PayeeName({ name, isCounted }: { name: string; isCounted: boolean }) {
  return (
    <span
      className={`relative block w-fit max-w-full truncate text-sm font-medium transition-colors ${isCounted ? 'text-ink' : 'text-muted'}`}
    >
      {name}
      <motion.span
        aria-hidden
        initial={false}
        animate={{ scaleX: isCounted ? 0 : 1 }}
        className="absolute inset-x-0 top-[55%] h-px origin-left bg-muted"
      />
    </span>
  );
}

function YearlyAmount({ payment, isCounted }: { payment: PaymentRowData; isCounted: boolean }) {
  const fmt = useFormatter();
  if (payment.yearlyMinor === null) {
    return <span className="block text-sm text-muted">No FX rate yet</span>;
  }
  return (
    <span
      className={`block text-sm font-medium tabular-nums transition-colors ${isCounted ? 'text-ink' : 'text-muted'}`}
    >
      <TotalAmount minor={payment.yearlyMinor} fmt={fmt} />
    </span>
  );
}

/** Its latest charges, the way to all of them, and Dismiss. */
function PaymentDetail({ payment }: { payment: PaymentRowData }) {
  return (
    <div className="flex flex-col gap-3 pt-1 pb-4 text-sm sm:pl-24">
      <ol
        aria-label="Latest charges"
        className="grid grid-cols-1 gap-x-8 gap-y-1 tabular-nums min-[26rem]:grid-cols-2"
      >
        {payment.latestCharges.map((charge) => (
          <li key={charge.key} className="flex justify-between gap-2">
            <span className="text-muted">{charge.dateText}</span>
            <span className="whitespace-nowrap">{charge.amountText}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-start gap-2">
        <Link href={payment.href} className={SMALL_BUTTON_CLASS}>
          See all {payment.charges.length} charges
        </Link>
        <ActionForm
          action={dismissRecurringPaymentAction.bind(null, [...payment.charges])}
          label={`Dismiss ${payment.name}`}
        >
          <button type="submit" className={SMALL_BUTTON_CLASS}>
            Dismiss
          </button>
        </ActionForm>
      </div>
    </div>
  );
}
