/*
 * PROTOTYPE, throwaway. Question: what should /mortgages look like with a more current, motion-led
 * design? Three variants on the existing route, read-only, switchable via `?variant=`:
 *   A  Cross-section: each Real Estate drawn to scale, its debt stacked inside; one opens in place.
 *   B  Stress test:   Loan-to-value as an instrument; drag values and read the headroom.
 *   C  Runway:        the debt over time, each Tranche ending at its Maturity date; scrub the date.
 * No `?variant=` is today's page. Outside development none of this renders.
 */
import { FIRST_RANK_LOAN_TO_VALUE, MAX_LOAN_TO_VALUE } from '@/lib/mortgages/loan-to-value';
import type { RateType } from '@/lib/mortgages/rate-types';
import type { MortgageOverview, MortgagesOverview } from '@/server/services/mortgages';

export const VARIANTS = [
  { key: 'current', name: 'Current page' },
  { key: 'A', name: 'Cross-section' },
  { key: 'B', name: 'Stress test' },
  { key: 'C', name: 'Runway' },
] as const;
export type VariantKey = (typeof VARIANTS)[number]['key'];

export const variantOf = (value: unknown): VariantKey =>
  VARIANTS.find((variant) => variant.key === value)?.key ?? 'current';

/** An open Tranche, its balance in CHF and positive. */
export interface ProtoTranche {
  id: string;
  mortgageId: string;
  name: string;
  rateType: RateType;
  rateBasisPoints: number;
  maturityDate: string | null;
  monthsLeft: number | null;
  owedMinor: number;
}

export interface ProtoData {
  overview: MortgagesOverview;
  tranches: ProtoTranche[];
}

/** One Real Estate, or the Mortgages secured on none, with every amount owed positive. */
export interface ProtoProperty {
  id: string;
  name: string;
  isRealEstate: boolean;
  valueMinor: number;
  owedMinor: number;
  netDebtMinor: number;
  mortgages: MortgageOverview[];
  tranches: ProtoTranche[];
}

// A balance with no FX rate counts as zero here; the real page must say so instead.
const owed = (minor: number | null) => 0 - (minor ?? 0);
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function propertiesOf({ overview, tranches }: ProtoData): ProtoProperty[] {
  const property = (
    base: Pick<ProtoProperty, 'id' | 'name' | 'isRealEstate' | 'valueMinor'>,
    mortgages: MortgageOverview[],
  ): ProtoProperty => ({
    ...base,
    mortgages,
    owedMinor: sum(mortgages.map((m) => owed(m.outstandingBalanceMinor))),
    netDebtMinor: sum(mortgages.map((m) => owed(m.netDebtMinor))),
    tranches: tranches.filter((t) => mortgages.some((m) => m.id === t.mortgageId)),
  });
  return [
    ...overview.realEstate.map(({ id, name, valueMinor, mortgages }) =>
      property({ id, name, valueMinor, isRealEstate: true }, mortgages),
    ),
    ...(overview.unsecured.length > 0
      ? [
          property(
            { id: 'unsecured', name: 'No Real Estate', valueMinor: 0, isRealEstate: false },
            overview.unsecured,
          ),
        ]
      : []),
  ];
}

export const LTV_MARKS = [
  { share: FIRST_RANK_LOAN_TO_VALUE, label: '⅔' },
  { share: MAX_LOAN_TO_VALUE, label: '80%' },
];

export const rateLabel = ({ rateType, rateBasisPoints }: ProtoTranche) =>
  `${rateType === 'saron' ? 'SARON + ' : ''}${(rateBasisPoints / 100).toFixed(2)}%`;

export const SPRING = { type: 'spring', stiffness: 260, damping: 32 } as const;
export const STILL = { duration: 0 } as const;
