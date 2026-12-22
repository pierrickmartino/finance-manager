'use client';

import { MotionConfig } from 'motion/react';
import { useState } from 'react';
import type { ProtoPayment } from './model';
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';

const VARIANTS = { A: VariantA, B: VariantB, C: VariantC };
export type VariantKey = keyof typeof VARIANTS;

interface RecurringPrototypeProps {
  variant: VariantKey;
  today: string;
  payments: ProtoPayment[];
}

/** PROTOTYPE: the chosen variant over the real data, with Dismiss and Restore held in memory. */
export function RecurringPrototype({ variant, today, payments }: RecurringPrototypeProps) {
  const [dismissedKeys, setDismissedKeys] = useState<readonly string[]>(() =>
    payments.filter((payment) => payment.isDismissed).map((payment) => payment.key),
  );
  const isDismissed = (payment: ProtoPayment) => dismissedKeys.includes(payment.key);
  const kept = payments.filter((payment) => !isDismissed(payment));
  const Variant = VARIANTS[variant];
  return (
    <MotionConfig reducedMotion="user">
      <div className="pb-20">
        <Variant
          key={variant}
          today={today}
          live={kept.filter((payment) => payment.state !== 'ended')}
          ended={kept.filter((payment) => payment.state === 'ended')}
          dismissed={payments.filter(isDismissed)}
          onDismiss={(key) => setDismissedKeys((keys) => [...keys, key])}
          onRestore={(key) => setDismissedKeys((keys) => keys.filter((other) => other !== key))}
        />
      </div>
    </MotionConfig>
  );
}
