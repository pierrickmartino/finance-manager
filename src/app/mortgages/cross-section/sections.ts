import { totalEquity } from '@/lib/mortgages/equity';
import { MORTGAGES_PATH } from '@/lib/mortgages/links';
import type {
  MortgageOverview,
  MortgagesOverview,
  RealEstateOverview,
} from '@/server/services/mortgages';

/** The section of the Mortgages naming no Real Estate, as `?open=` names it. */
export const UNSECURED_ID = 'unsecured';
const OPEN_PARAM = 'open';

/** A layer of a section's debt: a Tranche, or what of a Mortgage is in none. */
export interface Layer {
  /** The Tranche's id, or `restLayerId` of the Mortgage. */
  id: string;
  /** Its place among the section's Tranches, for its fill; null for what is in no Tranche. */
  order: number | null;
  /** Its height as a share of the section's. */
  share: number;
}

/**
 * One Real Estate as the page draws it, or the Mortgages naming none. What is owed reads
 * positive; a figure is null when it is unknown or has no meaning there.
 */
export interface Section {
  id: string;
  name: string;
  isRealEstate: boolean;
  isSold: boolean;
  valueMinor: number | null;
  owedMinor: number | null;
  equityMinor: number | null;
  netDebtMinor: number | null;
  loanToValue: number | null;
  mortgages: readonly MortgageOverview[];
  /** Its height as a share of the tallest section's. */
  height: number;
  /** Its value's height as a share of its own: under 1 when more is owed than it is worth. */
  valueHeight: number;
  /** From the top down, in the order its Mortgages list them; none when a balance is unknown. */
  layers: readonly Layer[];
}

/** The figures over the sections: every one's, or the open one's. */
export type Figures = Pick<
  Section,
  'valueMinor' | 'owedMinor' | 'equityMinor' | 'netDebtMinor' | 'loanToValue'
>;

export const restLayerId = (mortgageId: string): string => `rest-${mortgageId}`;

// 0 - owed, not -owed: nothing owed reads as 0, never -0.
export const owedOf = (balanceMinor: number | null): number | null =>
  balanceMinor === null ? null : 0 - balanceMinor;

function sumOrNull(values: readonly (number | null)[]): number | null {
  return values.reduce<number | null>(
    (total, value) => (total === null || value === null ? null : total + value),
    0,
  );
}

/**
 * The debt's layers, as shares of `extentMinor`. They fill exactly what is owed: a balance on the
 * other side (a loan Account in credit beside its Tranches) shrinks the others in proportion.
 */
function layersOf(
  mortgages: readonly MortgageOverview[],
  owedMinor: number | null,
  extentMinor: number,
): Layer[] {
  if (owedMinor === null || owedMinor <= 0) return [];
  const tranches = mortgages.flatMap((mortgage) => mortgage.tranches);
  const orderOf = new Map(tranches.map((tranche, index) => [tranche.id, index]));
  const drawn = mortgages
    .flatMap((mortgage) => [
      ...mortgage.tranches.map(({ id, chfBalanceMinor }) => ({
        id,
        order: orderOf.get(id)!,
        minor: owedOf(chfBalanceMinor) ?? 0,
      })),
      { id: restLayerId(mortgage.id), order: null, minor: owedOf(mortgage.notInTrancheMinor) ?? 0 },
    ])
    .filter((layer) => layer.minor > 0);
  const drawnMinor = drawn.reduce((total, layer) => total + layer.minor, 0);
  return drawn.map(({ id, order, minor }) => ({
    id,
    order,
    share: (minor / drawnMinor) * (owedMinor / extentMinor),
  }));
}

type SectionBase = Omit<Section, 'height' | 'valueHeight' | 'layers'>;

function baseOf(
  realEstate: RealEstateOverview | null,
  mortgages: readonly MortgageOverview[],
): SectionBase {
  return {
    id: realEstate?.id ?? UNSECURED_ID,
    name: realEstate?.name ?? 'Not secured on any Real Estate',
    isRealEstate: realEstate !== null,
    isSold: realEstate?.isSold ?? false,
    valueMinor: realEstate?.valueMinor ?? null,
    owedMinor: owedOf(sumOrNull(mortgages.map((item) => item.outstandingBalanceMinor))),
    equityMinor: realEstate?.equityMinor ?? null,
    netDebtMinor: owedOf(sumOrNull(mortgages.map((item) => item.netDebtMinor))),
    loanToValue: realEstate?.loanToValue ?? null,
    mortgages,
  };
}

/** What a section stands for in height: its value, or what is owed where that is more. */
const extentOf = ({ valueMinor, owedMinor }: SectionBase): number =>
  Math.max(valueMinor ?? 0, owedMinor ?? 0);

/** Every Real Estate by name, then the Mortgages naming none, on one scale. */
export function sectionsOf({ realEstate, unsecured }: MortgagesOverview): Section[] {
  const bases = [
    ...realEstate.map((item) => baseOf(item, item.mortgages)),
    ...(unsecured.length > 0 ? [baseOf(null, unsecured)] : []),
  ];
  const tallest = Math.max(...bases.map(extentOf), 0);
  return bases.map((base) => {
    const extent = extentOf(base);
    return {
      ...base,
      height: tallest === 0 ? 0 : extent / tallest,
      valueHeight: extent === 0 ? 0 : (base.valueMinor ?? 0) / extent,
      layers: layersOf(base.mortgages, base.owedMinor, extent),
    };
  });
}

/** The household's figures; Equity is the Real Estate's, a Mortgage naming none left out. */
export function totalFigures({ realEstate, totals }: MortgagesOverview): Figures {
  return {
    valueMinor: totals.valueMinor,
    owedMinor: owedOf(totals.outstandingBalanceMinor),
    equityMinor: totalEquity(realEstate),
    netDebtMinor: owedOf(totals.netDebtMinor),
    loanToValue: totals.loanToValue,
  };
}

/** The section `?open=` names, if it is one of them. */
export function openSectionOf(
  params: Pick<URLSearchParams, 'get'>,
  sections: readonly Section[],
): Section | undefined {
  const id = params.get(OPEN_PARAM);
  return sections.find((section) => section.id === id);
}

/** The page with `id` open, or none; its other parameters are kept. */
export function sectionHref(params: URLSearchParams, id: string | null): string {
  const kept = [...params].filter(([key]) => key !== OPEN_PARAM);
  const search = new URLSearchParams(id === null ? kept : [...kept, [OPEN_PARAM, id]]).toString();
  return search ? `${MORTGAGES_PATH}?${search}` : MORTGAGES_PATH;
}
