'use client';

import { useMoney } from './marks';

/** What an average reads when there is nothing to average (GLOSSARY: Period, ADR-0016). */
const NO_AVERAGE = '—';

/** An amount in the whole Base currency, as every Card's figures are; "—" where there is none. */
export function Amount({ value }: { value: number | null }) {
  const money = useMoney();
  return value === null ? NO_AVERAGE : money(value);
}
