import Link from 'next/link';
import { NAV_FORWARD } from '@/components/nav-transition';
import { BADGE_CLASS, GROUP_LABEL_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { rowClass } from '../view';

/** What a Holder has that is valued by hand: a Pension asset or a Life policy. */
export interface AssetRowItem {
  id: string;
  name: string;
  /** Its own page. */
  href: string;
  /** What it is, under its name. */
  detail: string;
  valueMinor: number;
  valueDate: string | null;
  isClosed: boolean;
}

interface AssetRowsProps {
  items: readonly AssetRowItem[];
  /** What the amounts are, said before their date: "Before tax", "Surrender value". */
  valueLabel: string;
  fmt: Formatter;
}

/** One kind of a Holder's assets, a row each, then the closed ones apart under `closedTitle`. */
export function AssetRows({
  items,
  closedTitle,
  ...rows
}: AssetRowsProps & { closedTitle: string }) {
  const open = items.filter(({ isClosed }) => !isClosed);
  const closed = items.filter(({ isClosed }) => isClosed);
  return (
    <>
      {open.length > 0 && <Rows items={open} {...rows} />}
      {closed.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className={GROUP_LABEL_CLASS}>{closedTitle}</h3>
          <Rows items={closed} {...rows} />
        </div>
      )}
    </>
  );
}

function Rows({ items, valueLabel, fmt }: AssetRowsProps) {
  return (
    <ul className="-mx-2 flex flex-col">
      {items.map((item) => (
        <li key={item.id}>
          <AssetRow item={item} valueLabel={valueLabel} fmt={fmt} />
        </li>
      ))}
    </ul>
  );
}

/** An asset: its name and what it is, then its value with its date, opening its own page. */
function AssetRow({
  item,
  valueLabel,
  fmt,
}: Omit<AssetRowsProps, 'items'> & {
  item: AssetRowItem;
}) {
  const { name, href, detail, valueMinor, valueDate, isClosed } = item;
  return (
    <Link transitionTypes={NAV_FORWARD} href={href} className={`flex ${rowClass(false, isClosed)}`}>
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate" title={name}>
            {name}
          </span>
          {isClosed && <span className={`shrink-0 ${BADGE_CLASS.neutral}`}>Closed</span>}
        </span>
        <span className="truncate text-xs text-muted">{detail}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end whitespace-nowrap tabular-nums">
        {valueDate === null ? (
          <span className="text-muted">No value yet</span>
        ) : (
          <>
            <span>{fmt.amount(valueMinor, { currency: BASE_CURRENCY })}</span>
            <span className="text-xs text-muted">
              {valueLabel}, {fmt.date(valueDate)}
            </span>
          </>
        )}
      </span>
    </Link>
  );
}
