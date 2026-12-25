import { z } from 'zod';
import { taxYearsFrom } from '@/lib/tax/year';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { isoDate } from '../fx/constants';

const taxYearsInput = z.object({ today: isoDate });

export type TaxYearsInput = z.input<typeof taxYearsInput>;

/** The Tax years to choose from as `today` sees them, latest first, over every Account. */
export async function listTaxYears(ctx: ServiceContext, input: TaxYearsInput): Promise<number[]> {
  const { today } = parseInput(taxYearsInput, input);
  const result = await ctx.db.query<{ first: string | null }>(
    'SELECT min(booking_date) AS first FROM "transaction"',
  );
  return taxYearsFrom(result.rows[0]?.first ?? null, today);
}
