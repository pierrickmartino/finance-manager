import { z } from 'zod';
import { monthsEarlier } from '@/lib/dates';
import { mortgagePath } from '@/lib/mortgages/links';
import type { ServiceContext } from '../context';
import {
  listMortgagesWithoutRealEstate,
  listTrancheMaturities,
  type TrancheMaturity,
} from '../mortgages';
import { attentionKind, type AttentionTone } from './kind';

/** How long before its Maturity date a Tranche is Maturing: time to fix a new rate. */
const MATURING_MONTHS = 6;

/** A Tranche with a balance left whose Maturity date is near (`maturing`) or passed (`matured`). */
interface TrancheMaturityItem<K extends 'maturing' | 'matured'> {
  kind: K;
  /** The Tranche. */
  subject: string;
  trancheName: string;
  mortgageName: string;
  maturityDate: string;
  /** The Mortgage page, where the Tranche and its Refinancing are seen. */
  href: ReturnType<typeof mortgagePath>;
  tone: AttentionTone;
}

/** A Tranche whose Maturity date is within six months, today included, with a balance left. */
export type MaturingAttentionItem = TrancheMaturityItem<'maturing'>;

/** A Tranche past its Maturity date with a balance left: its Refinancing is not recorded yet. */
export type MaturedAttentionItem = TrancheMaturityItem<'matured'>;

/** A Tranche with a Maturity date and a balance left today, as its Mortgage page shows it. */
type OwingTranche = Omit<TrancheMaturity, 'balanceMinor'>;

/**
 * The Tranches with a Maturity date and a balance left at the end of `today`, soonest Maturity
 * date first. A SARON Tranche with no Maturity date never matures; one repaid to zero (Refinanced)
 * is closed.
 */
async function readOwingTranches(ctx: ServiceContext, today: string): Promise<OwingTranche[]> {
  const tranches = await listTrancheMaturities(ctx, today);
  return tranches.filter(({ balanceMinor }) => balanceMinor !== 0);
}

/** The reads under way, by context and day: Maturing and Matured list together and share one. */
const pendingReads = new WeakMap<ServiceContext, Map<string, Promise<OwingTranche[]>>>();

/**
 * The owing Tranches, read once for the kinds listing them at the same time. The read is shared
 * only while it is under way, so a later listing sees any write made since.
 */
function owingTranches(ctx: ServiceContext, today: string): Promise<OwingTranche[]> {
  const byDay = pendingReads.get(ctx) ?? new Map<string, Promise<OwingTranche[]>>();
  pendingReads.set(ctx, byDay);
  const pending = byDay.get(today);
  if (pending) return pending;
  const read = readOwingTranches(ctx, today).finally(() => byDay.delete(today));
  byDay.set(today, read);
  return read;
}

function itemOf<K extends 'maturing' | 'matured'>(
  kind: K,
  tranche: OwingTranche,
): TrancheMaturityItem<K> {
  return {
    kind,
    subject: tranche.trancheId,
    trancheName: tranche.trancheName,
    mortgageName: tranche.mortgageName,
    maturityDate: tranche.maturityDate,
    href: mortgagePath(tranche.mortgageId),
    tone: 'warning',
  };
}

/**
 * Its form is the Maturity date: moved earlier, it got worse. It goes away by itself once the
 * Tranche is repaid to zero, and turns into Matured after its Maturity date.
 */
export const maturingKind = attentionKind<MaturingAttentionItem, string>({
  async list(ctx, today) {
    const tranches = await owingTranches(ctx, today);
    return tranches
      .filter(
        ({ maturityDate }) =>
          monthsEarlier(maturityDate, MATURING_MONTHS) <= today && today <= maturityDate,
      )
      .map((tranche) => itemOf('maturing', tranche));
  },
  form: (item) => item.maturityDate,
  formSchema: z.iso.date(),
  gotWorse: (now, seen) => now < seen,
});

/** Its form is the Maturity date, as for Maturing. It goes away once the Tranche is repaid to zero. */
export const maturedKind = attentionKind<MaturedAttentionItem, string>({
  async list(ctx, today) {
    const tranches = await owingTranches(ctx, today);
    return tranches
      .filter(({ maturityDate }) => maturityDate < today)
      .map((tranche) => itemOf('matured', tranche));
  },
  form: (item) => item.maturityDate,
  formSchema: z.iso.date(),
  gotWorse: (now, seen) => now < seen,
});

/** A Mortgage naming no Real Estate, as each created before Real Estate existed was left. */
export interface NoRealEstateAttentionItem {
  kind: 'no-real-estate';
  /** The Mortgage. */
  subject: string;
  mortgageName: string;
  /** The Mortgage page, where its Real Estate is chosen. */
  href: ReturnType<typeof mortgagePath>;
  tone: AttentionTone;
}

/** It has no form: it never gets worse, and goes away once the Mortgage names a Real Estate. */
export const noRealEstateKind = attentionKind<NoRealEstateAttentionItem, null>({
  async list(ctx) {
    const mortgages = await listMortgagesWithoutRealEstate(ctx);
    return mortgages.map(({ id, name }) => ({
      kind: 'no-real-estate',
      subject: id,
      mortgageName: name,
      href: mortgagePath(id),
      tone: 'warning',
    }));
  },
  form: () => null,
  formSchema: z.null(),
  gotWorse: () => false,
});
