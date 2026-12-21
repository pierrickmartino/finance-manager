import { z } from 'zod';
import { realEstateHref as datedRealEstateHref } from '@/lib/real-estate/links';

/** A Real Estate page's search parameters, as Next gives them. */
export type RealEstateParams = Readonly<Record<string, string | string[] | undefined>>;

const isoDate = z.iso.date();

/** The page's date (`?date=`): a missing, invalid or repeated one reads as today. */
export function realEstateDateOf({ date }: RealEstateParams, today: string): string {
  return isoDate.safeParse(date).success ? (date as string) : today;
}

/** The Real Estate page read on `date`; today stays out of the URL. */
export function realEstateHref(id: string, date: string, today: string): string {
  return datedRealEstateHref(id, date === today ? undefined : date);
}

/** What a Real Estate's dated value is called, in its forms and what they refuse. */
export const VALUATION_NOUN = 'Valuation';
