import type { ServiceContext } from '@/server/services/context';
import {
  createHolder,
  createLifePolicy,
  createPensionAsset,
  recordLifePolicyValue,
  recordPensionAssetValue,
  type LifePolicy,
  type PensionAsset,
} from '@/server/services/pension';

/** A pension fund of a Holder of its own, given each `[date, amount in CHF minor units]`. */
export async function seedPensionAsset(
  ctx: ServiceContext,
  name: string,
  values: readonly (readonly [date: string, amountMinor: number])[],
): Promise<PensionAsset> {
  const holder = await createHolder(ctx, { name: `Holder of ${name}` });
  const asset = await createPensionAsset(ctx, { name, holderId: holder.id, type: 'pension_fund' });
  for (const [date, amountMinor] of values) {
    await recordPensionAssetValue(ctx, asset.id, { date, amountMinor });
  }
  return asset;
}

/** A Life policy of a Holder of its own, given each `[date, surrender value in CHF minor units]`. */
export async function seedLifePolicy(
  ctx: ServiceContext,
  name: string,
  isTiedTo3a: boolean,
  values: readonly (readonly [date: string, amountMinor: number])[],
): Promise<LifePolicy> {
  const holder = await createHolder(ctx, { name: `Holder of ${name}` });
  const policy = await createLifePolicy(ctx, { name, holderId: holder.id, isTiedTo3a });
  for (const [date, amountMinor] of values) {
    await recordLifePolicyValue(ctx, policy.id, { date, amountMinor });
  }
  return policy;
}
