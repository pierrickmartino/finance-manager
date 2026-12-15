import type { ServiceContext } from '@/server/services/context';
import { createMortgage, type Mortgage } from '@/server/services/mortgages';
import { createRealEstate } from '@/server/services/real-estate';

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
