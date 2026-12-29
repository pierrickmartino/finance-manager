import { z } from 'zod';
import { monthsLater } from '@/lib/dates';
import { lifePolicyPath, pensionAssetPath } from '@/lib/pension/links';
import {
  listLifePolicies,
  listPensionAssets,
  type ValuedLifePolicy,
  type ValuedPensionAsset,
} from '../pension';
import { attentionKind, type AttentionTone } from './kind';

/** How long a value stands: a yearly certificate, with three months for it to arrive. */
export const CURRENT_VALUE_MONTHS = 15;

/**
 * Whether a value entered by hand is too old to stand on `today`. One that was never given, or that
 * is zero, never is: nothing is counted on it.
 */
export function isOldValue(
  { valueDate, valueMinor }: { valueDate: string | null; valueMinor: number },
  today: string,
): boolean {
  if (valueDate === null || valueMinor === 0) return false;
  return monthsLater(valueDate, CURRENT_VALUE_MONTHS) < today;
}

/** A Pension asset or Life policy whose last value is above zero and more than 15 months old. */
export interface OldValueAttentionItem {
  kind: 'old-value';
  /** The Pension asset's or Life policy's id, then its name. */
  subject: string;
  name: string;
  /** When its last value was dated. */
  valueDate: string;
  /** Its own page, where the new value is entered. */
  href: string;
  tone: AttentionTone;
}

/** The asset's item, or none: it has no value yet, is closed, or its last value is recent enough. */
function itemsOf(
  asset: ValuedPensionAsset | ValuedLifePolicy,
  href: string,
  today: string,
): OldValueAttentionItem[] {
  const { id, name, valueDate } = asset;
  if (valueDate === null || !isOldValue(asset, today)) return [];
  return [{ kind: 'old-value', subject: id, name, valueDate, href, tone: 'warning' }];
}

/**
 * Pension assets then Life policies, each by name. Its form is the last value's date: moved
 * earlier, it got worse. It goes away once a newer value is entered, even at the same amount.
 */
export const oldValueKind = attentionKind<OldValueAttentionItem, string>({
  async list(ctx, today) {
    const [assets, policies] = await Promise.all([
      listPensionAssets(ctx, { date: today }),
      listLifePolicies(ctx, { date: today }),
    ]);
    return [
      ...assets.flatMap((asset) => itemsOf(asset, pensionAssetPath(asset.id), today)),
      ...policies.flatMap((policy) => itemsOf(policy, lifePolicyPath(policy.id), today)),
    ];
  },
  form: (item) => item.valueDate,
  formSchema: z.iso.date(),
  gotWorse: (now, seen) => now < seen,
});
