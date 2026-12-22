'use client';

/** PROTOTYPE: throwaway. The few pieces the variants share; each owns its layout. */
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition, type ReactNode } from 'react';
import { AddButton } from '@/components/add-button';
import { useFormatter } from '@/components/formatter-provider';
import { NAV_BACK } from '@/components/nav-transition';
import { PeriodSegments } from '@/components/period-segments';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import type { PeriodPreset } from '@/lib/analytics/period';
import type { Ledger } from '@/server/services/accounts/ledger';

export interface VariantProps {
  ledger: Ledger;
  /** The page's own notices (mismatch, Completeness), rendered on the server. */
  notices: ReactNode;
}

export const EASE = [0.16, 1, 0.3, 1] as const;

/** An amount in the Ledger's Currency, without its code. */
export function useAmount(ledger: Ledger) {
  const fmt = useFormatter();
  return (minor: number) =>
    fmt.amount(minor, { currency: ledger.account.currency, hasCurrencyCode: false });
}

/** Reads another Period in place, so the variant stays mounted and can animate between the two. */
export function usePeriod(ledger: Ledger) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [picked, setPicked] = useState<PeriodPreset | null>(null);
  const href = (preset: PeriodPreset) => {
    const query = new URLSearchParams(searchParams);
    query.set('period', preset);
    return `${pathname}?${query}`;
  };
  const control = (
    <PeriodSegments
      action={pathname}
      label="Ledger Period"
      preset={ledger.preset}
      presets={ledger.presets}
      today={ledger.period.to}
      href={href}
      onNavigate={(_, preset) => {
        setPicked(preset);
        startTransition(() => router.replace(href(preset), { scroll: false }));
      }}
      pendingPreset={isPending ? picked : null}
    >
      <input type="hidden" name="variant" value={searchParams.get('variant') ?? ''} />
    </PeriodSegments>
  );
  return { control, isPending };
}

/** The Account's name, its Bank and the ways out of the Ledger. */
export function Header({ ledger, children }: { ledger: Ledger; children?: ReactNode }) {
  const { account } = ledger;
  const quiet = 'touch-target text-ink-soft hover:text-ink hover:underline';
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <Link
          transitionTypes={NAV_BACK}
          href="/accounts"
          className="touch-target text-sm text-muted hover:underline"
        >
          ← Accounts
        </Link>
        <h1 className={PAGE_TITLE_CLASS}>{account.name}</h1>
        <p className="text-sm text-muted">
          {account.bankName} · {account.currency}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {children}
        <Link href={accountHref(account.id, { tab: 'manage' })} className={quiet}>
          Manage
        </Link>
        <Link
          href={`/history?entityType=account&entityId=${encodeURIComponent(account.id)}`}
          className={quiet}
        >
          History
        </Link>
        <AddButton
          choices={[
            { kind: 'manual-transaction', item: 'Manual transaction' },
            { kind: 'balance-snapshot', item: 'Balance snapshot' },
          ]}
        />
      </div>
    </header>
  );
}

const DIGITS = '0123456789';

/**
 * An amount whose digits roll to their new value, each in its own place (keyed from the right, so
 * units stay units). Screen readers get the plain text.
 */
export function RollingAmount({
  text,
  className = '',
  isTracking = false,
}: {
  text: string;
  className?: string;
  /** Following a pointer or the scroll: near-instant, or the figure is never readable. */
  isTracking?: boolean;
}) {
  const characters = [...text];
  return (
    <span className={`inline-flex tabular-nums ${className}`}>
      <span className="sr-only">{text}</span>
      {characters.map((character, index) => {
        const place = characters.length - index;
        const digit = DIGITS.indexOf(character);
        if (digit === -1) {
          return (
            <span key={`mark-${place}`} aria-hidden className="whitespace-pre">
              {character}
            </span>
          );
        }
        return (
          <span
            key={place}
            aria-hidden
            className="relative inline-block overflow-hidden [clip-path:inset(0)]"
          >
            <span className="invisible">0</span>
            <span
              className={`absolute inset-x-0 top-0 flex flex-col ease-[cubic-bezier(0.16,1,0.3,1)] motion-safe:transition-transform ${isTracking ? 'duration-75' : 'duration-500'}`}
              style={{ transform: `translateY(-${digit * 10}%)` }}
            >
              {[...DIGITS].map((each) => (
                <span key={each}>{each}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
