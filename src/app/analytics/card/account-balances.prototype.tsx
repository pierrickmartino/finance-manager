'use client';

/**
 * PROTOTYPE, throw away: three variants of the Account balances Card splitting loan Accounts
 * (Debt) from the rest (Liquid assets), each with its subtotal and the net total, switchable via
 * `?variant=` on /analytics. `?variant=current` keeps today's strip. Assumption: Debt = kind
 * 'loan' only; every other kind (credit card and 3a included) counts as Liquid assets.
 */

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Logo } from '@/components/logo';
import { PrototypeSwitcher } from '@/components/prototype-switcher';
import type { AccountBalancesCard as Card, PrototypeAccountRow } from '@/lib/analytics/cards';
import { BankStrip } from './bank-strip';
import { useMoney } from './marks';

type Money = (minor: number) => string;

export const PROTOTYPE_VARIANTS = [
  { key: 'A', name: 'Two strips' },
  { key: 'B', name: 'Balance sheet' },
  { key: 'C', name: 'Figures first' },
  { key: 'current', name: 'Today' },
] as const;

const isDebt = (row: PrototypeAccountRow): boolean => row.kind === 'loan';

const sum = (rows: readonly PrototypeAccountRow[]): number =>
  rows.reduce((total, row) => total + (row.chfMinor ?? 0), 0);

const plural = (count: number): string => `${count} Account${count === 1 ? '' : 's'}`;

const tone = (value: number): string => (value < 0 ? 'text-negative' : '');

interface Split {
  liquid: PrototypeAccountRow[];
  debt: PrototypeAccountRow[];
  liquidTotal: number;
  debtTotal: number;
  net: number;
}

function split(rows: readonly PrototypeAccountRow[]): Split {
  const liquid = rows.filter((row) => !isDebt(row));
  const debt = rows.filter(isDebt);
  const liquidTotal = sum(liquid);
  const debtTotal = sum(debt);
  return { liquid, debt, liquidTotal, debtTotal, net: liquidTotal + debtTotal };
}

interface BankGroup {
  bankId: string;
  bankName: string;
  logoUrl: string | null;
  rows: PrototypeAccountRow[];
  total: number;
}

function byBank(rows: readonly PrototypeAccountRow[]): BankGroup[] {
  const groups = new Map<string, BankGroup>();
  for (const row of rows) {
    const group = groups.get(row.bankId);
    groups.set(row.bankId, {
      bankId: row.bankId,
      bankName: row.bankName,
      logoUrl: row.logoUrl,
      rows: [...(group?.rows ?? []), row],
      total: (group?.total ?? 0) + (row.chfMinor ?? 0),
    });
  }
  return [...groups.values()].sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
}

/** The existing strip's Bank links, by Bank id. */
const bankHrefs = (card: Card): Map<string, string> =>
  new Map(card.strip.items.map((item) => [item.key, item.href]));

const RAMP = ['bg-ramp-1', 'bg-ramp-2', 'bg-ramp-3', 'bg-ramp-4', 'bg-ramp-5'] as const;

function NetRow({
  net,
  count,
  href,
  money,
}: {
  net: number;
  count: number;
  href: string;
  money: Money;
}) {
  return (
    <Link
      href={href}
      className="flex items-baseline justify-between gap-3 border-t border-rule-strong pt-2 font-semibold hover:underline"
    >
      <span>
        Net <span className="text-xs font-normal text-muted">· {plural(count)}</span>
      </span>
      <span className={`tabular-nums ${tone(net)}`}>{money(net)}</span>
    </Link>
  );
}

/* ---------- A: two strips, one per side, each closed by its subtotal ---------- */

function StripSection({
  title,
  groups,
  total,
  isDebtSide,
  hrefs,
  money,
}: {
  title: string;
  groups: BankGroup[];
  total: number;
  isDebtSide: boolean;
  hrefs: Map<string, string>;
  money: Money;
}) {
  const whole = groups.reduce((acc, group) => acc + Math.abs(group.total), 0);
  const fill = (rank: number) =>
    isDebtSide ? 'bg-negative/60' : RAMP[Math.min(rank, RAMP.length - 1)]!;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</p>
      <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        {groups.map((group, rank) => (
          <span
            key={group.bankId}
            className={fill(rank)}
            style={{ width: `${whole === 0 ? 0 : (Math.abs(group.total) / whole) * 100}%` }}
          />
        ))}
      </div>
      <ul className="flex flex-col">
        {groups.map((group, rank) => (
          <li key={group.bankId}>
            <Link
              href={hrefs.get(group.bankId) ?? '#'}
              className="flex items-center gap-2 rounded-md py-1 text-sm hover:bg-sunken"
            >
              <span aria-hidden className={`h-6 w-1 shrink-0 rounded-full ${fill(rank)}`} />
              <Logo name={group.bankName} logoUrl={group.logoUrl} />
              <span className="min-w-0 flex-1 truncate">{group.bankName}</span>
              <span className="text-xs text-muted">{plural(group.rows.length)}</span>
              <span className={`shrink-0 text-right tabular-nums ${tone(group.total)}`}>
                {money(group.total)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between border-t border-rule pt-1.5 text-sm font-medium">
        <span>{title} subtotal</span>
        <span className={`tabular-nums ${tone(total)}`}>{money(total)}</span>
      </div>
    </div>
  );
}

function VariantA({ card, money }: { card: Card; money: Money }) {
  const parts = split(card.prototypeAccounts ?? []);
  const hrefs = bankHrefs(card);
  return (
    <div className="flex flex-col gap-5">
      <StripSection
        title="Liquid assets"
        groups={byBank(parts.liquid)}
        total={parts.liquidTotal}
        isDebtSide={false}
        hrefs={hrefs}
        money={money}
      />
      {parts.debt.length > 0 && (
        <StripSection
          title="Debt"
          groups={byBank(parts.debt)}
          total={parts.debtTotal}
          isDebtSide
          hrefs={hrefs}
          money={money}
        />
      )}
      <NetRow
        net={parts.net}
        count={parts.liquid.length + parts.debt.length}
        href={card.strip.totalHref}
        money={money}
      />
    </div>
  );
}

/* ---------- B: balance sheet, Accounts in two columns side by side ---------- */

function LedgerColumn({
  title,
  rows,
  total,
  money,
}: {
  title: string;
  rows: PrototypeAccountRow[];
  total: number;
  money: Money;
}) {
  const sorted = [...rows].sort((a, b) => Math.abs(b.chfMinor ?? 0) - Math.abs(a.chfMinor ?? 0));
  return (
    <div className="flex min-w-0 flex-col">
      <p className="border-b border-rule-strong pb-1 text-xs font-semibold tracking-wide text-muted uppercase">
        {title}
      </p>
      <ul className="flex flex-1 flex-col divide-y divide-rule">
        {sorted.map((row) => (
          <li key={row.id}>
            <Link
              href={`/accounts/${row.id}`}
              className="flex items-center gap-2 py-1.5 text-sm hover:bg-sunken"
            >
              <Logo name={row.bankName} logoUrl={row.logoUrl} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{row.name}</span>
                <span className="block truncate text-xs text-muted">{row.bankName}</span>
              </span>
              <span className={`shrink-0 tabular-nums ${tone(row.chfMinor ?? 0)}`}>
                {row.chfMinor === null ? '—' : money(row.chfMinor)}
              </span>
            </Link>
          </li>
        ))}
        {rows.length === 0 && <li className="py-1.5 text-sm text-muted">None</li>}
      </ul>
      <div className="flex items-baseline justify-between border-t border-rule-strong pt-1.5 text-sm font-semibold">
        <span>Subtotal</span>
        <span className={`tabular-nums ${tone(total)}`}>{money(total)}</span>
      </div>
    </div>
  );
}

function VariantB({ card, money }: { card: Card; money: Money }) {
  const parts = split(card.prototypeAccounts ?? []);
  return (
    <div className="@container flex flex-col gap-4">
      <div className="grid gap-x-6 gap-y-4 @xl:grid-cols-2">
        <LedgerColumn
          title="Liquid assets"
          rows={parts.liquid}
          total={parts.liquidTotal}
          money={money}
        />
        <LedgerColumn title="Debt" rows={parts.debt} total={parts.debtTotal} money={money} />
      </div>
      <NetRow
        net={parts.net}
        count={parts.liquid.length + parts.debt.length}
        href={card.strip.totalHref}
        money={money}
      />
    </div>
  );
}

/* ---------- C: the three figures first, one scale bar, Accounts folded away ---------- */

function Figure({
  label,
  value,
  money,
  isLead,
}: {
  label: string;
  value: number;
  money: Money;
  isLead?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="text-xs text-muted">{label}</span>
      <span
        className={`whitespace-nowrap tabular-nums ${isLead ? 'text-3xl font-semibold' : 'text-base'} ${tone(value)}`}
      >
        {money(value)}
      </span>
    </div>
  );
}

function Folded({
  title,
  rows,
  money,
}: {
  title: string;
  rows: PrototypeAccountRow[];
  money: Money;
}) {
  return (
    <details className="group border-t border-rule py-1.5 text-sm">
      <summary className="flex cursor-pointer items-center justify-between text-muted">
        <span>
          {title} · {plural(rows.length)}
        </span>
        <span aria-hidden className="group-open:rotate-90">
          ›
        </span>
      </summary>
      <ul className="mt-1 flex flex-col">
        {byBank(rows).map((group) => (
          <li key={group.bankId} className="flex flex-col py-1">
            <span className="flex items-center gap-2 text-xs text-muted">
              <Logo name={group.bankName} logoUrl={group.logoUrl} size="sm" />
              {group.bankName}
            </span>
            {group.rows.map((row) => (
              <Link
                key={row.id}
                href={`/accounts/${row.id}`}
                className="flex justify-between gap-2 py-0.5 pl-7 hover:underline"
              >
                <span className="truncate">{row.name}</span>
                <span className={`tabular-nums ${tone(row.chfMinor ?? 0)}`}>
                  {row.chfMinor === null ? '—' : money(row.chfMinor)}
                </span>
              </Link>
            ))}
          </li>
        ))}
      </ul>
    </details>
  );
}

function VariantC({ card, money }: { card: Card; money: Money }) {
  const parts = split(card.prototypeAccounts ?? []);
  const scale = Math.max(Math.abs(parts.liquidTotal), Math.abs(parts.debtTotal), 1);
  const width = (value: number) => `${(Math.abs(value) / scale) * 100}%`;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-x-3 gap-y-2 [&>:last-child]:order-first [&>:last-child]:col-span-2">
        <Figure label="Liquid assets" value={parts.liquidTotal} money={money} />
        <Figure label="Debt" value={parts.debtTotal} money={money} />
        <Figure label="Net" value={parts.net} money={money} isLead />
      </div>
      <div aria-hidden className="flex flex-col gap-1">
        <span className="h-3 rounded-full bg-ramp-1" style={{ width: width(parts.liquidTotal) }} />
        <span
          className="h-3 rounded-full bg-negative/60"
          style={{ width: width(parts.debtTotal) }}
        />
      </div>
      <div>
        <Folded title="Liquid assets" rows={parts.liquid} money={money} />
        {parts.debt.length > 0 && <Folded title="Debt" rows={parts.debt} money={money} />}
      </div>
    </div>
  );
}

/** The variant `?variant=` asks for, with the floating switcher. */
export function AccountBalancesPrototype({ card }: { card: Card }) {
  const money = useMoney();
  const variant = useSearchParams().get('variant') ?? 'A';
  return (
    <>
      {variant === 'A' && <VariantA card={card} money={money} />}
      {variant === 'B' && <VariantB card={card} money={money} />}
      {variant === 'C' && <VariantC card={card} money={money} />}
      {variant === 'current' && <BankStrip mark={card.strip} />}
      <PrototypeSwitcher variants={PROTOTYPE_VARIANTS} current={variant} />
    </>
  );
}
