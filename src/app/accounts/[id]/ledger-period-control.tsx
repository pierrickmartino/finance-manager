'use client';

import type { ReactElement } from 'react';
import { PeriodSegments } from '@/components/period-segments';
import { accountHref } from '@/lib/accounts/links';
import type { PeriodPreset } from '@/lib/analytics/period';

interface LedgerPeriodControlProps {
  accountId: string;
  /** The Ledger's Period preset: its segment is the chosen one. */
  preset: PeriodPreset;
  /** The presets offered for this Account, in the presets' order. */
  presets: readonly PeriodPreset[];
  /** Today, which names the presets ("Since 2025"). */
  today: string;
}

/**
 * The Ledger's Period control (ADR-0021, ADR-0025), offering only this Account's presets. The
 * choice is kept in the Account page's own `period` parameter, apart from Analytics' Period.
 */
export function LedgerPeriodControl({
  accountId,
  preset,
  presets,
  today,
}: LedgerPeriodControlProps): ReactElement {
  return (
    <PeriodSegments
      action={accountHref(accountId)}
      label="Ledger Period"
      preset={preset}
      presets={presets}
      today={today}
      href={(value) => accountHref(accountId, { period: value })}
    />
  );
}
