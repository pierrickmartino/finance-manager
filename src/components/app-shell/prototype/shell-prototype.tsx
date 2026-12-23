'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { AppShell } from '../app-shell';
import type { ServedAttentionItems } from '../use-attention-items';
import { PrototypeSwitcher } from './prototype-switcher';
import type { SearchEntry } from './search-model';
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';

/**
 * PROTOTYPE: throwaway. The question: what should the shell look like with a top bar holding
 * breadcrumbs and a search over everything? Three variants, switchable by `?variant=`, on every
 * signed-in page, with its real data. The app's own links drop the parameter, so the last variant
 * is remembered for the browser tab. Only the layout mounts this, and never in production.
 */
const VARIANTS = {
  A: 'Bar over the page',
  B: 'Address line',
  C: 'Trail is the navigation',
  current: 'Shell as it is today',
} as const;
type VariantKey = keyof typeof VARIANTS;

const STORAGE_KEY = 'prototype-shell-variant';
const isVariant = (value: string | null): value is VariantKey =>
  value !== null && value in VARIANTS;

/**
 * The bar takes the window's top 3rem, where pages stick their own headers and size their tables.
 * The real change would give those pages a token for it.
 */
const BAR_OFFSET_CSS = `
  main [data-sticky-header], main [class*='xl:top-6'] { top: 3rem !important; }
  /* A named view-transition group is a backdrop root: blur inside the bar can't reach the page. */
  [data-prototype-bar] { --float-opacity: 100%; }
  /* The frame around B's and C's search shows the focus; the box within it would say it twice. */
  [data-framed-search] [cmdk-input]:focus-visible { outline: none; }
  html:has([data-sticky-header]) { scroll-padding-top: 9.5rem; }
  @media (width >= 40rem) { html:has([data-sticky-header]) { scroll-padding-top: 7.5rem; } }
  main [class*='max-h-[calc(100dvh-14.5rem)]'] { max-height: calc(100dvh - 14.5rem) !important; }
  @media (width >= 48rem) {
    main [class*='max-h-[calc(100dvh-14.5rem)]'] { max-height: calc(100dvh - 15rem) !important; }
  }
  @media (width >= 64rem) {
    main [class*='max-h-[calc(100dvh-14.5rem)]'] { max-height: calc(100dvh - 12rem) !important; }
  }
  ::view-transition-group(app-topbar) { z-index: 101; animation: none; }
  ::view-transition-old(app-topbar), ::view-transition-new(app-topbar) { animation: none; }
`;

export interface VariantProps {
  index: Promise<SearchEntry[]>;
  attentionItems: ServedAttentionItems;
  children: ReactNode;
}

const noSubscription = () => () => {};

/**
 * Signed out, and on first-run setup, the shell as it is: setup signs the user in and then shows
 * the recovery codes, so its page must not be remounted by a change of shell.
 */
export function ShellPrototype({
  index,
  attentionItems,
  children,
}: Partial<VariantProps> & { children: ReactNode }) {
  const isSetup = usePathname() === '/setup';
  if (!index || !attentionItems || isSetup) {
    return (
      <AppShell showNavigation={index !== undefined} attentionItems={attentionItems}>
        {children}
      </AppShell>
    );
  }
  return (
    <SwitchedShell index={index} attentionItems={attentionItems}>
      {children}
    </SwitchedShell>
  );
}

function SwitchedShell({ children, ...props }: VariantProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const asked = params.get('variant');
  const remembered = useSyncExternalStore(
    noSubscription,
    () => sessionStorage.getItem(STORAGE_KEY),
    () => null,
  );
  const wanted = asked ?? remembered;
  const variant: VariantKey = isVariant(wanted) ? wanted : 'A';
  useEffect(() => sessionStorage.setItem(STORAGE_KEY, variant), [variant]);

  function choose(key: VariantKey) {
    const next = new URLSearchParams(params);
    next.set('variant', key);
    router.replace(`${pathname}?${next}`, { scroll: false });
  }

  return (
    <>
      {variant !== 'current' && <style>{BAR_OFFSET_CSS}</style>}
      {variant === 'A' && <VariantA {...props}>{children}</VariantA>}
      {variant === 'B' && <VariantB {...props}>{children}</VariantB>}
      {variant === 'C' && <VariantC {...props}>{children}</VariantC>}
      {variant === 'current' && (
        <AppShell showNavigation attentionItems={props.attentionItems}>
          {children}
        </AppShell>
      )}
      <PrototypeSwitcher variants={VARIANTS} current={variant} onChange={choose} />
    </>
  );
}
