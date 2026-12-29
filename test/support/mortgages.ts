import type { ServiceContext } from '@/server/services/context';
import type { Account } from '@/server/services/accounts';
import {
  addTranche,
  createMortgage,
  type Mortgage,
  type TrancheTermsInput,
} from '@/server/services/mortgages';
import { createRealEstate } from '@/server/services/real-estate';
import { openTestAccount } from './tax';

/**
 * Creates a Mortgage the way the app does, secured on a new Real Estate of its own, named
 * "<Mortgage name> Real Estate". For tests about anything but the Mortgage's Real Estate.
 */
export async function createSecuredMortgage(
  ctx: ServiceContext,
  input: { name: string },
): Promise<Mortgage> {
  const realEstate = await createRealEstate(ctx, { name: `${input.name.trim()} Real Estate` });
  return createMortgage(ctx, { name: input.name, realEstateId: realEstate.id });
}

/** What a seeded Mortgage owes, on a loan Account of its own, and how. */
export interface OwingMortgageInput {
  name: string;
  owedMinor: number;
  /** Null for a Mortgage created before a Mortgage named its Real Estate. */
  realEstateId: string | null;
  currency?: string;
  terms?: Partial<TrancheTermsInput>;
}

/** A Mortgage owing `owedMinor` since 2023 on one loan Account, "<name> loan", held by one Tranche. */
export async function seedOwingMortgage(
  ctx: ServiceContext,
  { name, owedMinor, realEstateId, currency = 'CHF', terms = {} }: OwingMortgageInput,
): Promise<{ id: string; loan: Account; trancheId: string }> {
  const startDate = terms.startDate ?? '2023-01-01';
  const loan = await openTestAccount(ctx, `${name} loan`, {
    kind: 'loan',
    currency,
    openingBalanceMinor: -owedMinor,
    openingDate: startDate,
  });
  const { id } =
    realEstateId === null
      ? await createSecuredMortgage(ctx, { name })
      : await createMortgage(ctx, { name, realEstateId });
  const tranche = await addTranche(ctx, id, {
    accountId: loan.id,
    rateType: 'fixed',
    rateBasisPoints: 110,
    maturityDate: '2033-01-01',
    amountBorrowedMinor: owedMinor,
    ...terms,
    startDate,
  });
  if (realEstateId === null) {
    await ctx.db.query('UPDATE mortgage SET real_estate_id = NULL WHERE id = $1', [id]);
  }
  return { id, loan, trancheId: tranche.id };
}
