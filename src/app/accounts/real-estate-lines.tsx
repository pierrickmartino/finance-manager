import Link from 'next/link';
import { BADGE_CLASS, GROUP_LABEL_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { realEstatePath } from '@/lib/real-estate/links';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import type { RealEstateValue } from '@/server/services/real-estate';
import { rowClass, totalChfMinor } from './view';

const HEADING_ID = 'accounts-real-estate';

/**
 * Each Real Estate under the Accounts, as Net worth counts it (ADR-0045): its name, a sold one
 * marked and muted, and its value on the page's date in whole CHF, each linking to its Real
 * Estate page.
 * The heading carries their CHF total, as a Bank's does. Nothing when there is none.
 */
export function RealEstateLines({
  realEstate,
  fmt,
}: {
  realEstate: readonly RealEstateValue[];
  fmt: Formatter;
}) {
  if (realEstate.length === 0) return null;
  const { amountMinor } = totalChfMinor([], realEstate);
  const whole = (minor: number) => fmt.amount(minor, { currency: BASE_CURRENCY, isWhole: true });
  return (
    <section aria-labelledby={HEADING_ID} className="flex flex-col">
      <div
        className={`flex items-center justify-between gap-3 px-2 pt-3 pb-1 ${GROUP_LABEL_CLASS}`}
      >
        <h2 id={HEADING_ID} className="truncate">
          Real Estate
        </h2>
        <span className="shrink-0 whitespace-nowrap tabular-nums">{whole(amountMinor)}</span>
      </div>
      <ul className="flex flex-col">
        {realEstate.map((item) => (
          <li key={item.id}>
            <Link href={realEstatePath(item.id)} className={`flex ${rowClass(false, item.isSold)}`}>
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate" title={item.name}>
                  {item.name}
                </span>
                {item.isSold && <span className={`shrink-0 ${BADGE_CLASS.neutral}`}>Sold</span>}
              </span>
              <span className="shrink-0 whitespace-nowrap tabular-nums">
                {whole(item.valueMinor)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
