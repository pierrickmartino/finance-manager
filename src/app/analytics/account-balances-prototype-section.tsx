/**
 * PROTOTYPE, throwaway: hands the real Account balances card's data to the prototype variants
 * (./account-balances-prototype.tsx) and mounts the variant switcher. Only reached with
 * `?variant=` outside production.
 */

import { PrototypeSwitcher } from '@/components/prototype-switcher';
import type { AnalyticsCard } from '@/server/services/analytics';
import {
  AccountBalancesPrototype,
  PROTOTYPE_VARIANTS,
  type PrototypeBalances,
} from './account-balances-prototype';

export async function AccountBalancesPrototypeSection({
  card,
  variant,
}: {
  card: Promise<AnalyticsCard>;
  variant: string;
}) {
  const { data, unconvertedCount } = await card;
  const balances: PrototypeBalances = {
    banks: (data?.rows ?? []).map((row, i) => ({
      id: row.key ?? String(i),
      name: row.label,
      amount: data!.rowTotals[i] ?? null,
      href: data!.hrefs.rowTotals[i] ?? '/banks',
      logoUrl: data!.rowBanks?.[i]?.logoUrl ?? null,
      accountCount: data!.rowBanks?.[i]?.accountCount ?? 0,
    })),
    total: data?.total ?? null,
    totalHref: data?.hrefs.total ?? '/banks',
    unconvertedCount,
  };
  return (
    <>
      <AccountBalancesPrototype data={balances} variant={variant} />
      <PrototypeSwitcher variants={PROTOTYPE_VARIANTS} current={variant} />
    </>
  );
}
