// PROTOTYPE — throwaway. Redesign of /mortgages: three variants on the existing route,
// switchable via `?variant=` (current, A, B, C). Delete this folder once a variant wins.
// Loads per-Real-Estate and per-Mortgage summaries one by one (N reads): fine for a prototype,
// not for the real page.

import type { Formatter } from '@/lib/format';
import { nextMaturity } from '@/lib/mortgages/timeline';
import type { ServiceContext } from '@/server/services/context';
import {
  getMortgageSummary,
  getRealEstateSummary,
  listMortgages,
  type MortgageSummary,
  type RealEstateSummary,
  type TrancheSummary,
} from '@/server/services/mortgages';
import { listRealEstate } from '@/server/services/real-estate';

export interface ProtoData {
  date: string;
  realEstate: RealEstateSummary[];
  mortgages: MortgageSummary[];
  fmt: Formatter;
}

export interface VariantProps {
  data: ProtoData;
}

export async function loadProtoData(
  ctx: ServiceContext,
  date: string,
  fmt: Formatter,
): Promise<ProtoData> {
  const [list, mortgages] = await Promise.all([listRealEstate(ctx, { date }), listMortgages(ctx)]);
  const [realEstate, summaries] = await Promise.all([
    Promise.all(list.map((item) => getRealEstateSummary(ctx, item.id, { date }))),
    Promise.all(mortgages.map((mortgage) => getMortgageSummary(ctx, mortgage.id, { date }))),
  ]);
  return { date, realEstate, mortgages: summaries, fmt };
}

export const openTranches = (summary: MortgageSummary): TrancheSummary[] =>
  summary.tranches.filter((tranche) => !tranche.isClosed);

/** Contract rate weighted by CHF balance over open Tranches; SARON margins counted as-is. */
export function weightedRateBasisPoints(tranches: readonly TrancheSummary[]): number | null {
  const weighted = tranches.filter((tranche) => tranche.chfBalanceMinor !== null);
  const total = weighted.reduce((sum, tranche) => sum + Math.abs(tranche.chfBalanceMinor!), 0);
  if (total === 0) return null;
  const sum = weighted.reduce(
    (acc, tranche) => acc + tranche.rateBasisPoints * Math.abs(tranche.chfBalanceMinor!),
    0,
  );
  return Math.round(sum / total);
}

export const nextOpenMaturity = (summary: MortgageSummary): TrancheSummary | null =>
  nextMaturity(summary.tranches, summary.date);

/** Mortgages grouped under the Real Estate they are secured on; unsecured ones last. */
export function groupByRealEstate(data: ProtoData): {
  realEstate: RealEstateSummary | null;
  mortgages: MortgageSummary[];
}[] {
  const groups = data.realEstate.map((item) => ({
    realEstate: item as RealEstateSummary | null,
    mortgages: data.mortgages.filter((mortgage) => mortgage.realEstate?.id === item.id),
  }));
  const unsecured = data.mortgages.filter((mortgage) => mortgage.realEstate === null);
  return unsecured.length > 0 ? [...groups, { realEstate: null, mortgages: unsecured }] : groups;
}

/** Sum of values, or null when any is null. */
export const sumOrNull = (values: readonly (number | null)[]): number | null =>
  values.some((value) => value === null)
    ? null
    : values.reduce<number>((sum, value) => sum + value!, 0);

export interface Totals {
  valueMinor: number;
  /** Negative: owed. */
  outstandingMinor: number | null;
  netDebtMinor: number | null;
  equityMinor: number | null;
  loanToValue: number | null;
}

export function totalsOf(data: ProtoData): Totals {
  const held = data.realEstate.filter((item) => !item.isSold);
  const valueMinor = held.reduce((sum, item) => sum + item.valueMinor, 0);
  const outstandingMinor = sumOrNull(data.mortgages.map((m) => m.outstandingBalanceMinor));
  const netDebtMinor = sumOrNull(data.mortgages.map((m) => m.netDebtMinor));
  const equityMinor = outstandingMinor === null ? null : valueMinor + outstandingMinor;
  const loanToValue =
    outstandingMinor === null || valueMinor === 0 ? null : -outstandingMinor / valueMinor;
  return { valueMinor, outstandingMinor, netDebtMinor, equityMinor, loanToValue };
}
