import { z } from 'zod';
import { realEstatePath } from '@/lib/real-estate/links';

export { realEstatePath };

/** A Real Estate page's search parameters, as Next gives them. */
export type RealEstateParams = Readonly<Record<string, string | string[] | undefined>>;

const isoDate = z.iso.date();

/** The page's date (`?date=`): a missing, invalid or repeated one reads as today. */
export function realEstateDateOf({ date }: RealEstateParams, today: string): string {
  return isoDate.safeParse(date).success ? (date as string) : today;
}

/** The Real Estate page read on `date`; today stays out of the URL. */
export function realEstateHref(id: string, date: string, today: string): string {
  const path = realEstatePath(id);
  return date === today ? path : `${path}?${new URLSearchParams({ date }).toString()}`;
}
