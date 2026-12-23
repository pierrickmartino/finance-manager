// PROTOTYPE, throwaway: see data.ts.
import type { ServiceContext } from '@/server/services/context';
import { getMortgageSummary, type MortgagesOverview } from '@/server/services/mortgages';
import type { ProtoTranche, VariantKey } from './data';
import { VariantA } from './variant-a';
import { VariantB } from './variant-b';
import { VariantC } from './variant-c';

const COMPONENTS = { A: VariantA, B: VariantB, C: VariantC };

interface PrototypeProps {
  ctx: ServiceContext;
  overview: MortgagesOverview;
  variant: Exclude<VariantKey, 'current'>;
}

/** Reads every open Tranche, a summary per Mortgage (fine here, one query for the real page). */
export async function MortgagesPrototype({ ctx, overview, variant }: PrototypeProps) {
  const mortgages = [
    ...overview.realEstate.flatMap((item) => item.mortgages),
    ...overview.unsecured,
  ];
  const summaries = await Promise.all(
    mortgages.map(({ id }) => getMortgageSummary(ctx, id, { date: overview.date })),
  );
  const tranches = summaries.flatMap((summary) =>
    summary.tranches
      .filter((tranche) => !tranche.isClosed)
      .map((tranche): ProtoTranche => ({
        id: tranche.id,
        mortgageId: summary.id,
        name: tranche.name,
        rateType: tranche.rateType,
        rateBasisPoints: tranche.rateBasisPoints,
        maturityDate: tranche.maturityDate,
        monthsLeft: tranche.monthsLeft,
        owedMinor: Math.max(0, 0 - (tranche.chfBalanceMinor ?? 0)),
      })),
  );
  const Variant = COMPONENTS[variant];
  return <Variant data={{ overview, tranches }} />;
}
