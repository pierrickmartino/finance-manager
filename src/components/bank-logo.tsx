'use client';

import { useState } from 'react';
import { bankMonogram } from '@/lib/banks/website';

interface BankLogoProps {
  /** The Bank's name: its monogram, when there is no logo to show. */
  name: string;
  /** Its website's favicon; null with no website. */
  logoUrl: string | null;
}

/**
 * A Bank's logo (docs/design-system.md, "Bank logo"): its website's favicon on a near-white
 * plate, so a dark mark still reads on the navy, or its monogram in `sunken` when it has no
 * website or the favicon fails to load. Decorative: the Bank's name is always beside it.
 */
export function BankLogo({ name, logoUrl }: BankLogoProps) {
  const [hasFailed, setHasFailed] = useState(false);
  if (logoUrl === null || hasFailed) {
    return (
      <span
        aria-hidden
        data-testid="bank-monogram"
        className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sunken text-xs font-semibold text-ink-soft"
      >
        {bankMonogram(name)}
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-ink"
    >
      {/* A tiny third-party favicon: next/image would only proxy it through the server. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logoUrl}
        alt=""
        width={20}
        height={20}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setHasFailed(true)}
        // A favicon can fail before hydration, when onError isn't listening yet.
        ref={(img) => {
          if (img?.complete && img.naturalWidth === 0) setHasFailed(true);
        }}
        className="size-5"
      />
    </span>
  );
}
