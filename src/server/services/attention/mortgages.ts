import { z } from 'zod';
import { monthsEarlier } from '@/lib/dates';
import { mortgageHref } from '@/lib/mortgages/links';
import type { ServiceContext } from '../context';
import { getMortgageSummary, listMortgages } from '../mortgages';
import { attentionKind, type AttentionTone } from './kind';

/** How long before its Maturity date a Tranche is Maturing: time to fix a new rate. */
const MATURING_MONTHS = 6;

/** A Tranche with a balance left whose Maturity date is near (`maturing`) or passed (`matured`). */
interface TrancheMaturityItem<K extends 'maturing' | 'matured'> {
  kind: K;
  /** The Tranche's loan Account. */
  subject: string;
  trancheName: string;
  mortgageName: string;
  maturityDate: string;
  /** The Mortgage page, where the Tranche and its Refinancing are seen. */
  href: ReturnType<typeof mortgageHref>;
  tone: AttentionTone;
}

/** A Tranche whose Maturity date is within six months, today included, with a balance left. */
export type MaturingAttentionItem = TrancheMaturityItem<'maturing'>;

/** A Tranche past its Maturity date with a balance left: its Refinancing is not recorded yet. */
export type MaturedAttentionItem = TrancheMaturityItem<'matured'>;

/** A Tranche with a Maturity date and a balance left today, as its Mortgage page shows it. */
interface OwingTranche {
  accountId: string;
  trancheName: string;
  mortgageId: string;
  mortgageName: string;
  maturityDate: string;
}

/**
 * The Tranches with a Maturity date and a balance left at the end of `today`, soonest Maturity
 * date first. A SARON Tranche with no Maturity date never matures; one repaid to zero (Refinanced)
 * is closed.
 */
async function owingTranches(ctx: ServiceContext, today: string): Promise<OwingTranche[]> {
  const mortgages = await listMortgages(ctx);
  const summaries = await Promise.all(
    mortgages.map((mortgage) => getMortgageSummary(ctx, mortgage.id, { date: today })),
  );
  return summaries
    .flatMap((summary) =>
      summary.tranches.flatMap((tranche) =>
        tranche.maturityDate === null || tranche.balanceMinor === 0
          ? []
          : [
              {
                accountId: tranche.accountId,
                trancheName: tranche.accountName,
                mortgageId: summary.id,
                mortgageName: summary.name,
                maturityDate: tranche.maturityDate,
              },
            ],
      ),
    )
    .toSorted((a, b) => a.maturityDate.localeCompare(b.maturityDate));
}

function itemOf<K extends 'maturing' | 'matured'>(
  kind: K,
  tranche: OwingTranche,
): TrancheMaturityItem<K> {
  return {
    kind,
    subject: tranche.accountId,
    trancheName: tranche.trancheName,
    mortgageName: tranche.mortgageName,
    maturityDate: tranche.maturityDate,
    href: mortgageHref(tranche.mortgageId),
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
