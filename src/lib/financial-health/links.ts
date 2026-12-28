import { type Period, periodPageHref, unpinnedPage } from '@/lib/analytics/period';

/** Financial health's page (GLOSSARY). */
export const FINANCIAL_HEALTH_PATH = '/financial-health';

/** Its name, wherever the app says it. */
export const FINANCIAL_HEALTH = 'Financial health';

/** Financial health read over a Period. It has no Card Periods. */
export const financialHealthHref = (period: Period): string =>
  periodPageHref(FINANCIAL_HEALTH_PATH, unpinnedPage(period));
