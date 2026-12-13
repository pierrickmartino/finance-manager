/** PROTOTYPE (throwaway): where the /categories redesign stands, as its URL names it. */
import { DEFAULT_PERIOD, isPeriodPreset, type PeriodPreset } from '@/lib/analytics/period';
import type { CategoryGroupType } from '@/server/services/categories';

export interface ProtoLocation {
  variant: string;
  period: PeriodPreset;
  group?: string;
  category?: string;
  type?: CategoryGroupType;
}

export function protoParams(location: ProtoLocation): URLSearchParams {
  const params = new URLSearchParams();
  params.set('variant', location.variant);
  if (location.period !== DEFAULT_PERIOD.preset) params.set('period', location.period);
  if (location.group) params.set('group', location.group);
  if (location.category) params.set('category', location.category);
  if (location.type) params.set('type', location.type);
  return params;
}

export function protoHref(location: ProtoLocation): string {
  return `/categories?${protoParams(location).toString()}`;
}

const TYPES = ['income', 'expense', 'capital'] as const;

export function protoLocationOf(
  params: Readonly<Record<string, string | string[] | undefined>>,
): ProtoLocation {
  const one = (key: string) => (typeof params[key] === 'string' ? params[key] : undefined);
  const type = one('type');
  const period = one('period');
  return {
    variant: one('variant') ?? 'A',
    period: isPeriodPreset(period) ? period : DEFAULT_PERIOD.preset,
    group: one('group'),
    category: one('category'),
    type: TYPES.find((t) => t === type),
  };
}
