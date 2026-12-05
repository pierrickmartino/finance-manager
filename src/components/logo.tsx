'use client';

import { useState } from 'react';
import { monogram } from '@/lib/website';

/** The plate's size: `md` (32px) beside a heading or in a key, `sm` (24px) in a dense list row. */
export type LogoSize = 'sm' | 'md';

const PLATE_CLASS: Record<LogoSize, string> = {
  sm: 'size-6 rounded-md',
  md: 'size-8 rounded-lg',
};

const MARK_CLASS: Record<LogoSize, string> = { sm: 'size-4', md: 'size-5' };
const MARK_PX: Record<LogoSize, number> = { sm: 16, md: 20 };
const MONOGRAM_TEXT_CLASS: Record<LogoSize, string> = { sm: 'text-[10px]', md: 'text-xs' };

interface LogoProps {
  /** The Bank's or Payee's name: its monogram, when there is no logo to show. */
  name: string;
  /** Its logo's address on the app's own origin (`logoUrl`); null with no website. */
  logoUrl: string | null;
  size?: LogoSize;
}

/**
 * A Bank's or Payee's logo (docs/design-system.md, "Logo"): its website's own icon, fetched by
 * the app and served from its own origin (ADR-0026), on a near-white plate, so a dark mark still
 * reads on the dark page; or its monogram in `sunken` when it has no website or the logo fails to load
 * (the app answers 404 when it has none). Decorative: the name is always beside it.
 */
export function Logo({ name, logoUrl, size = 'md' }: LogoProps) {
  const [hasFailed, setHasFailed] = useState(false);
  const plate = `flex shrink-0 items-center justify-center ${PLATE_CLASS[size]}`;
  if (logoUrl === null || hasFailed) {
    return (
      <span
        aria-hidden
        data-testid="logo-monogram"
        className={`${plate} bg-sunken font-semibold text-ink-soft ${MONOGRAM_TEXT_CLASS[size]}`}
      >
        {monogram(name)}
      </span>
    );
  }
  return (
    <span aria-hidden className={`${plate} bg-ink`}>
      {/* A tiny icon the app already serves: next/image would only proxy it again. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logoUrl}
        alt=""
        width={MARK_PX[size]}
        height={MARK_PX[size]}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setHasFailed(true)}
        // A logo can fail before hydration, when onError isn't listening yet.
        ref={(img) => {
          if (img?.complete && img.naturalWidth === 0) setHasFailed(true);
        }}
        className={MARK_CLASS[size]}
      />
    </span>
  );
}
