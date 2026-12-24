import { Icon } from '@/components/app-shell/icon';
import { SignedChange } from '@/components/signed-change';
import { CARD_CLASS, ICON_BUTTON_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { HEAD_CELL, NUMBER_CELL, NUMBER_HEAD_CELL } from '@/components/table-cells';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { capitalized } from '@/lib/text';
import type { ActionResult } from '@/server/actions';
import { DeleteDatedValueButton, EditDatedValueForm, type DatedAmount } from './dated-value-forms';

interface DatedAmountChange extends DatedAmount {
  /** Since the value before it; null on the first. */
  changeMinor: number | null;
}

interface DatedValueActions {
  /** Server actions, each taking the value's id first. */
  update: (id: string, previous: unknown, formData: FormData) => Promise<ActionResult<DatedAmount>>;
  remove: (id: string) => Promise<ActionResult>;
}

interface DatedValuesSectionProps extends DatedValueActions {
  /** One value inside a sentence: "Valuation", "value". Its plural adds an "s". */
  noun: string;
  /** Newest first. */
  values: readonly DatedAmountChange[];
  /** Shows whole CHF, as every Real Estate amount is. */
  isWhole?: boolean;
  fmt: Formatter;
}

/**
 * What an item was worth over time: its values, newest first, each with its change since the one
 * before, to edit or delete. One is added from the page's Add button.
 */
export function DatedValuesSection({ noun, values, ...row }: DatedValuesSectionProps) {
  const label = capitalized(noun);
  const title = `${label}s`;
  const id = title.toLowerCase().replaceAll(' ', '-');
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className={SECTION_TITLE_CLASS}>
        {title}
      </h2>
      {values.length > 0 && (
        <div className={`${CARD_CLASS} relative overflow-x-auto`}>
          <table aria-label={title} className="w-full text-sm">
            <thead className="border-b border-rule">
              <tr>
                <th className={HEAD_CELL}>Date</th>
                <th className={NUMBER_HEAD_CELL}>{label}</th>
                <th className={NUMBER_HEAD_CELL}>Change</th>
                <th className={HEAD_CELL}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {values.map((value) => (
                <DatedValueRow key={value.id} noun={noun} value={value} {...row} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

interface DatedValueRowProps extends Omit<DatedValuesSectionProps, 'values'> {
  value: DatedAmountChange;
}

function DatedValueRow({ noun, value, update, remove, isWhole = false, fmt }: DatedValueRowProps) {
  const { id, date, amountMinor, changeMinor } = value;
  const amount = { id, date, amountMinor };
  // The buttons centre on the figures, wrapped or not. An open edit form makes the row tall: its
  // cells then line up at the top, where the 28px buttons' smaller padding centres them on the text.
  return (
    <tr className="align-middle has-[details[open]]:align-top pointer-coarse:h-11">
      <td className="px-3 py-2 tabular-nums">{fmt.date(date)}</td>
      <td className={NUMBER_CELL}>
        {fmt.amount(amountMinor, { currency: BASE_CURRENCY, isWhole })}
      </td>
      <td className={NUMBER_CELL}>
        {/* A change since the value before; a dash on the first. */}
        {changeMinor === null ? (
          <span className="text-muted">—</span>
        ) : (
          <SignedChange minor={changeMinor} currency={BASE_CURRENCY} fmt={fmt} isWhole={isWhole} />
        )}
      </td>
      <td className="py-1 pr-3">
        <div className="flex items-start justify-end gap-1 pointer-coarse:gap-4">
          <details className="group">
            <summary
              aria-label={`Edit the ${noun} of ${fmt.date(date)}`}
              title="Edit"
              className={`${ICON_BUTTON_CLASS.quiet} list-none group-open:bg-sunken`}
            >
              <Icon name="pencil" />
            </summary>
            <div className="mt-3">
              <EditDatedValueForm noun={noun} value={amount} action={update.bind(null, id)} />
            </div>
          </details>
          <DeleteDatedValueButton noun={noun} value={amount} action={remove.bind(null, id)} />
        </div>
      </td>
    </tr>
  );
}
