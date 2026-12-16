import { MORTGAGES_PATH } from '@/lib/mortgages/links';

/** The Real Estate section of the Mortgages page. */
export const REAL_ESTATE_SECTION_HREF = `${MORTGAGES_PATH}#real-estate`;

/** A Real Estate page's link: it lives beside the Mortgages, with no navigation item of its own. */
export const realEstatePath = (id: string): string => `${MORTGAGES_PATH}/real-estate/${id}`;

/** A Real Estate page read on `date`; with no date, it reads today. */
export function realEstateHref(id: string, date?: string): string {
  const path = realEstatePath(id);
  return date ? `${path}?${new URLSearchParams({ date }).toString()}` : path;
}
