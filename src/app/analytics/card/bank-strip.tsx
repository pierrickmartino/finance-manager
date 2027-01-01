'use client';

import { GROUP_LABEL_CLASS, ROW_LINK_CLASS } from '@/components/surface';
import Link from 'next/link';
import { Icon, type IconName } from '@/components/app-shell/icon';
import { Logo } from '@/components/logo';
import { NET_WORTH_INCLUDING_PENSION } from '@/lib/pension/links';
import type { AccountBalancesNet, AccountBalancesPension } from '@/lib/analytics/cards';
import type {
  BankStripItem,
  BankStripMark,
  LifePolicyStripItem,
  RealEstateStripItem,
  RealEstateStripMark,
} from '@/lib/reporting/bank-strip';
import { useMoney } from './marks';

/**
 * Analytics' Account balances by Bank (docs/design-system/charts.md, "Account balances and Recent transactions"), one strip per side,
 * Liquid assets, Locked then Debt: its label and subtotal on one line, every Bank in one stacked bar,
 * then a key of the Banks, largest first (a colour tick matching its segment, its logo, its name, a
 * dot per Account and its balance). A side holding one thing is that one row: a full bar and a
 * subtotal would only say it again (ADR-0065). A Life policy stands among the Banks of its side
 * with a shield in place of the logo and no dots (ADR-0048). Real Estate, before Debt, is the same strip
 * with a house in place of the logo and no dots: it isn't an Account (ADR-0045). The Net worth
 * row closes the Card.
 */

type Money = (minor: number) => string;

/** The ramp steps the Banks take, largest first; the smaller ones share the last. */
const RAMP_STEPS = ['bg-ramp-1', 'bg-ramp-2', 'bg-ramp-3', 'bg-ramp-4', 'bg-ramp-5'] as const;

/** Dots shown before the rest of a Bank's Accounts read as "+n". */
const MAX_DOTS = 5;

const accounts = (count: number): string => `${count} Account${count === 1 ? '' : 's'}`;

const realEstate = (count: number): string => `${count} Real Estate`;

const lifePolicies = (count: number): string =>
  `${count} Life ${count === 1 ? 'policy' : 'policies'}`;

type StripItem = BankStripItem | LifePolicyStripItem | RealEstateStripItem;

const isNegative = (item: StripItem): boolean => (item.value ?? 0) < 0;

/** An item's colour: its ramp step by rank, or translucent `negative` below zero. */
function toneOf(item: StripItem, rank: number): string {
  return isNegative(item) ? 'bg-negative/60' : RAMP_STEPS[Math.min(rank, RAMP_STEPS.length - 1)]!;
}

const amountText = (value: number | null, money: Money): string =>
  value === null ? '—' : money(value);

/** One dot per Account, up to five, then "+n"; said as "3 Accounts" to assistive technology. */
function AccountDots({ count }: { count: number }) {
  const shown = Math.min(count, MAX_DOTS);
  return (
    <span className="flex shrink-0 items-center gap-1">
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} aria-hidden className="size-1.5 rounded-full bg-ink-soft" />
      ))}
      {count > shown && (
        <span aria-hidden className="ml-1 text-xs text-muted tabular-nums">
          +{count - shown}
        </span>
      )}
      <span className="sr-only">{accounts(count)}</span>
    </span>
  );
}

/** What has no logo, in the place of a Bank's: an icon on the monogram's plate. */
function IconMark({ name }: { name: IconName }) {
  return (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sunken text-ink-soft"
    >
      <Icon name={name} className="size-4" />
    </span>
  );
}

/** What stands before an item's name: a Bank's logo, a Life policy's shield or a Real Estate's house. */
function ItemMarks({ item }: { item: StripItem }) {
  if ('isLifePolicy' in item) return <IconMark name="shield" />;
  if (!('accountCount' in item)) return <IconMark name="mortgages" />;
  return <Logo name={item.name} logoUrl={item.logoUrl} />;
}

const wholeUnits = (minor: number): number => Math.round(minor / 100);

/** Whether the amounts as shown, each rounded-sm to whole francs, miss their shown subtotal. */
function isOffByRounding({ items, total }: BankStripMark | RealEstateStripMark): boolean {
  if (total === null || items.some((item) => item.value === null)) return false;
  const shown = items.reduce((sum, item) => sum + wholeUnits(item.value!), 0);
  return shown !== wholeUnits(total);
}

interface BankStripProps {
  mark: BankStripMark | RealEstateStripMark;
  /** The section it draws: "Liquid assets", "Locked", "Real Estate" or "Debt". */
  label: string;
}

export function BankStrip({ mark, label }: BankStripProps) {
  const money = useMoney();
  const hasSeveral = mark.items.length > 1;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <p className={GROUP_LABEL_CLASS}>
          {label}
          {hasSeveral && <span className="sr-only"> subtotal</span>}
          {hasSeveral && isOffByRounding(mark) && (
            <span className="font-normal"> · amounts rounded</span>
          )}
        </p>
        {hasSeveral && (
          <p className="shrink-0 text-sm font-medium whitespace-nowrap tabular-nums">
            {amountText(mark.total, money)}
          </p>
        )}
      </div>
      {hasSeveral && (
        <div
          aria-hidden
          data-testid="bank-strip-bar"
          className="flex h-3 gap-px overflow-hidden rounded-full"
        >
          {mark.items.map((item, rank) => (
            <span
              key={item.key}
              className={toneOf(item, rank)}
              style={{ width: `${item.share * 100}%` }}
            />
          ))}
        </div>
      )}
      <ul aria-label={label} className="flex flex-col">
        {mark.items.map((item, rank) => (
          <li key={item.key}>
            <Link
              href={item.href}
              className="flex items-center gap-2 rounded-md py-1 text-sm hover:bg-sunken pointer-coarse:py-2"
            >
              {hasSeveral && (
                <span
                  aria-hidden
                  className={`h-6 w-1 shrink-0 rounded-full ${toneOf(item, rank)}`}
                />
              )}
              <ItemMarks item={item} />
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              {'accountCount' in item && <AccountDots count={item.accountCount} />}
              {'isLifePolicy' in item && <span className="sr-only">Life policy</span>}
              {/* A balance is stated, never coloured (ADR-0044). */}
              <span className="shrink-0 text-right whitespace-nowrap tabular-nums">
                {amountText(item.value, money)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What the foot counts: its Accounts, then its Real Estate and Life policies when there are any. */
const countedText = (net: AccountBalancesNet): string =>
  [
    accounts(net.accountCount),
    ...(net.realEstateCount > 0 ? [realEstate(net.realEstateCount)] : []),
    ...(net.lifePolicyCount > 0 ? [lifePolicies(net.lifePolicyCount)] : []),
  ].join(' · ');

/** The Card's foot: Net worth today, Liquid assets, Locked, Real Estate and Debt, opening the Banks page. */
export function NetRow({ net }: { net: AccountBalancesNet }) {
  const money = useMoney();
  return (
    <Link
      href={net.href}
      className={`flex items-baseline justify-between gap-3 border-t border-rule-strong pt-2 font-semibold pointer-coarse:py-3 ${ROW_LINK_CLASS}`}
    >
      <span>
        Net worth <span className="text-xs font-normal text-muted">· {countedText(net)}</span>
      </span>
      <span className="whitespace-nowrap tabular-nums">{amountText(net.total, money)}</span>
    </Link>
  );
}

/** Beside Net worth, quieter than it: Net worth including pension, opening the Pension page. */
export function PensionRow({ pension }: { pension: AccountBalancesPension }) {
  const money = useMoney();
  return (
    <Link
      href={pension.href}
      className={`flex items-baseline justify-between gap-3 text-sm font-medium text-ink-soft pointer-coarse:py-3 ${ROW_LINK_CLASS}`}
    >
      <span>{NET_WORTH_INCLUDING_PENSION}</span>
      <span className="whitespace-nowrap tabular-nums">
        {money(pension.netWorthIncludingPensionMinor)}
      </span>
    </Link>
  );
}
