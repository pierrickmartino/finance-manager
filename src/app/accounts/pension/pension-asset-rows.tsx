import Link from 'next/link';
import { NAV_FORWARD } from '@/components/nav-transition';
import { BADGE_CLASS, GROUP_LABEL_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { pensionAssetPath } from '@/lib/pension/links';
import { PENSION_ASSET_TYPE_LABELS } from '@/lib/pension/types';
import type { ValuedPensionAsset } from '@/server/services/pension';
import { rowClass } from '../view';

interface PensionAssetRowsProps {
  pensionAssets: readonly ValuedPensionAsset[];
  fmt: Formatter;
}

/** A Holder's Pension assets, a row each, then the closed ones apart under a label of their own. */
export function PensionAssetRows({ pensionAssets, fmt }: PensionAssetRowsProps) {
  const open = pensionAssets.filter(({ isClosed }) => !isClosed);
  const closed = pensionAssets.filter(({ isClosed }) => isClosed);
  return (
    <>
      {open.length > 0 && <Rows pensionAssets={open} fmt={fmt} />}
      {closed.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className={GROUP_LABEL_CLASS}>Closed Pension assets</h3>
          <Rows pensionAssets={closed} fmt={fmt} />
        </div>
      )}
    </>
  );
}

function Rows({ pensionAssets, fmt }: PensionAssetRowsProps) {
  return (
    <ul className="-mx-2 flex flex-col">
      {pensionAssets.map((pensionAsset) => (
        <li key={pensionAsset.id}>
          <PensionAssetRow pensionAsset={pensionAsset} fmt={fmt} />
        </li>
      ))}
    </ul>
  );
}

/** A Pension asset: its name and type, then its value with its date, opening its own page. */
function PensionAssetRow({
  pensionAsset,
  fmt,
}: {
  pensionAsset: ValuedPensionAsset;
  fmt: Formatter;
}) {
  const { id, name, type, valueMinor, valueDate, isClosed } = pensionAsset;
  return (
    <Link
      transitionTypes={NAV_FORWARD}
      href={pensionAssetPath(id)}
      className={`flex ${rowClass(false, isClosed)}`}
    >
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate" title={name}>
            {name}
          </span>
          {isClosed && <span className={`shrink-0 ${BADGE_CLASS.neutral}`}>Closed</span>}
        </span>
        <span className="truncate text-xs text-muted">{PENSION_ASSET_TYPE_LABELS[type]}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end whitespace-nowrap tabular-nums">
        {valueDate === null ? (
          <span className="text-muted">No value yet</span>
        ) : (
          <>
            <span>{fmt.amount(valueMinor, { currency: BASE_CURRENCY })}</span>
            <span className="text-xs text-muted">Before tax, {fmt.date(valueDate)}</span>
          </>
        )}
      </span>
    </Link>
  );
}
