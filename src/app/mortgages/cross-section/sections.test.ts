import { describe, expect, it } from 'vitest';
import type {
  MortgageOverview,
  MortgagesOverview,
  RealEstateOverview,
  TrancheOverview,
} from '@/server/services/mortgages';
import {
  openSectionOf,
  restLayerId,
  sectionHref,
  sectionsOf,
  totalFigures,
  UNSECURED_ID,
} from './sections';

const tranche = (id: string, chfBalanceMinor: number | null): TrancheOverview => ({
  id,
  name: id,
  rateType: 'fixed',
  rateBasisPoints: 110,
  maturityDate: '2030-01-01',
  monthsLeft: 36,
  chfBalanceMinor,
});

const mortgage = (id: string, fields: Partial<MortgageOverview> = {}): MortgageOverview => ({
  id,
  name: id,
  tranches: [],
  notInTrancheMinor: 0,
  outstandingBalanceMinor: 0,
  netDebtMinor: 0,
  nextMaturity: null,
  ...fields,
});

const home = (id: string, fields: Partial<RealEstateOverview> = {}): RealEstateOverview => ({
  id,
  name: id,
  valueMinor: 1000,
  valueDate: '2026-01-01',
  isSold: false,
  equityMinor: 1000,
  loanToValue: 0,
  mortgages: [],
  ...fields,
});

const overview = (
  realEstate: RealEstateOverview[],
  unsecured: MortgageOverview[] = [],
): MortgagesOverview => ({
  date: '2026-06-30',
  realEstate,
  unsecured,
  totals: { valueMinor: 0, outstandingBalanceMinor: 0, netDebtMinor: 0, loanToValue: null },
});

describe('sectionsOf', () => {
  it('draws every Real Estate on the scale of the tallest', () => {
    const sections = sectionsOf(overview([home('a'), home('b', { valueMinor: 250 })]));

    expect(sections.map((section) => section.height)).toEqual([1, 0.25]);
  });

  it('stacks a layer per Tranche, then what is in none, up to what is owed', () => {
    const loan = mortgage('m', {
      tranches: [tranche('t1', -300), tranche('t2', -200)],
      notInTrancheMinor: -100,
      outstandingBalanceMinor: -600,
    });

    const [section] = sectionsOf(overview([home('a', { mortgages: [loan] })]));

    expect(section!.owedMinor).toBe(600);
    expect(section!.layers).toEqual([
      { id: 't1', order: 0, share: 0.3 },
      { id: 't2', order: 1, share: expect.closeTo(0.2) },
      { id: restLayerId('m'), order: null, share: expect.closeTo(0.1) },
    ]);
  });

  it('keeps the layers to what is owed when a loan Account is in credit beside them', () => {
    const loan = mortgage('m', {
      tranches: [tranche('t1', -600)],
      notInTrancheMinor: 100,
      outstandingBalanceMinor: -500,
    });

    const [section] = sectionsOf(overview([home('a', { mortgages: [loan] })]));

    expect(section!.layers).toEqual([{ id: 't1', order: 0, share: 0.5 }]);
  });

  it('is as tall as what is owed when that is more than the value', () => {
    const loan = mortgage('m', {
      tranches: [tranche('t1', -2000)],
      outstandingBalanceMinor: -2000,
    });

    const [section] = sectionsOf(overview([home('a', { mortgages: [loan] })]));

    expect(section).toMatchObject({ height: 1, valueHeight: 0.5, layers: [{ share: 1 }] });
  });

  it('draws no debt, and says none, when a balance has no FX rate', () => {
    const loan = mortgage('m', {
      tranches: [tranche('t1', -300), tranche('t2', null)],
      outstandingBalanceMinor: null,
      netDebtMinor: null,
    });

    const [section] = sectionsOf(overview([home('a', { equityMinor: null, mortgages: [loan] })]));

    expect(section).toMatchObject({ owedMinor: null, netDebtMinor: null, layers: [] });
  });

  it('closes with the Mortgages naming no Real Estate, with no value or Equity', () => {
    const legacy = mortgage('m', { outstandingBalanceMinor: -400, notInTrancheMinor: -400 });

    const sections = sectionsOf(overview([home('a')], [legacy]));

    expect(sections[1]).toMatchObject({
      id: UNSECURED_ID,
      isRealEstate: false,
      valueMinor: null,
      equityMinor: null,
      owedMinor: 400,
      height: 0.4,
    });
  });

  it('gives a Real Estate with no value and no debt no height', () => {
    const [section] = sectionsOf(overview([home('a', { valueMinor: 0 })]));

    expect(section).toMatchObject({ height: 0, valueHeight: 0, layers: [] });
  });
});

describe('totalFigures', () => {
  it('reads what is owed positive, and sums the Equity', () => {
    const data = {
      ...overview([home('a', { equityMinor: 400 }), home('b', { equityMinor: -100 })]),
      totals: {
        valueMinor: 2000,
        outstandingBalanceMinor: -1700,
        netDebtMinor: -1500,
        loanToValue: 0.85,
      },
    };

    expect(totalFigures(data)).toEqual({
      valueMinor: 2000,
      owedMinor: 1700,
      equityMinor: 300,
      netDebtMinor: 1500,
      loanToValue: 0.85,
    });
  });

  it('has no Equity when one is unknown', () => {
    expect(totalFigures(overview([home('a'), home('b', { equityMinor: null })])).equityMinor).toBe(
      null,
    );
  });
});

describe('the open section in the URL', () => {
  const sections = sectionsOf(overview([home('a'), home('b')]));

  it('is the one named, or none when the name is unknown', () => {
    expect(openSectionOf(new URLSearchParams('open=b'), sections)?.id).toBe('b');
    expect(openSectionOf(new URLSearchParams('open=x'), sections)).toBeUndefined();
    expect(openSectionOf(new URLSearchParams(), sections)).toBeUndefined();
  });

  it('opens and closes keeping the other parameters', () => {
    expect(sectionHref(new URLSearchParams('add=mortgage&open=a'), 'b')).toBe(
      '/mortgages?add=mortgage&open=b',
    );
    expect(sectionHref(new URLSearchParams('open=a'), null)).toBe('/mortgages');
  });
});
