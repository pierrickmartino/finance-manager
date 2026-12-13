import Link from 'next/link';
import { DateField } from '@/components/date-field';
import { Menu } from '@/components/menu';
import {
  CARD_CLASS,
  CHOICE_PILL_CLASS,
  FILTER_CHIP_CLASS,
  GHOST_BUTTON_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { swissToday } from '@/lib/dates';
import type { Account } from '@/server/services/accounts';
import {
  CATEGORY_GROUP_TYPE_LABELS,
  CATEGORY_GROUP_TYPES,
  type CategoryGroup,
} from '@/server/services/categories';
import type { Payee } from '@/server/services/payees';
import type { Tag } from '@/server/services/tags';
import {
  AMOUNT_FIELD_LABELS,
  transactionsExportHref,
  transactionsHref,
  type AmountErrors,
  type AmountField,
  type SearchValues,
} from './search';
import {
  datePresets,
  DIRECTION_LABELS,
  filterChips,
  moreFiltersCount,
  type DatePreset,
} from './toolbar';

const INPUT_BASE = 'w-full rounded-md border bg-surface px-3 py-1.5 text-sm';
const INPUT = `${INPUT_BASE} border-rule-strong`;
/** A field whose value can't be read: edged in the negative tone, next to its message. */
const INVALID_INPUT = `${INPUT_BASE} border-negative`;
const FIELD = 'flex flex-col gap-1';
const LABEL = 'text-xs font-medium text-ink-soft';

/** A panel field's id, so its label names it alone (a wrapping label would add its value). */
const fieldId = (name: string) => `transactions-filter-${name}`;

export interface ToolbarLists {
  accounts: Account[];
  groups: CategoryGroup[];
  payees: Payee[];
  tags: Tag[];
}

interface TransactionToolbarProps {
  values: SearchValues;
  /** Amount fields that can't be read: the "More filters" panel opens with them marked. */
  amountErrors: AmountErrors;
  lists: ToolbarLists;
  fmt: Formatter;
}

/**
 * The search form as a toolbar above the list: a GET form, so every search is a URL. The text
 * search leads; every other filter waits under "More filters" and still submits with it. The
 * date presets and the active filters' chips below are links to the list they make.
 */
export function TransactionToolbar({ values, amountErrors, lists, fmt }: TransactionToolbarProps) {
  const presets = datePresets(swissToday());
  // Each filter shows once: dates by their lit preset or else their chip, never in the count.
  const chips = filterChips(values, lists, (iso) => fmt.date(iso), presets);
  const moreCount = moreFiltersCount(values);
  return (
    // Keyed on the values so the fields follow client-side navigation between searches.
    <form
      key={JSON.stringify(values)}
      method="get"
      action="/transactions"
      aria-label="Search Transactions"
      // Above the list, so the "More filters" panel opens over it: the toolbar is a stacking
      // context of its own, which the panel's z-index can't leave.
      className={`${CARD_CLASS} relative z-20 flex flex-col gap-3 p-3`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <label className="min-w-48 flex-1">
          <span className="sr-only">Search</span>
          <input
            name="text"
            defaultValue={values.text}
            placeholder="Search description, name, reference"
            className={INPUT}
          />
        </label>
        <button type="submit" className={PRIMARY_BUTTON_CLASS}>
          Search
        </button>
        <Menu
          trigger={moreCount > 0 ? `More filters · ${moreCount}` : 'More filters'}
          triggerClassName={SECONDARY_BUTTON_CLASS}
          shouldSpanContainerOnPhone
          isInitiallyOpen={Object.keys(amountErrors).length > 0}
        >
          <MoreFilters values={values} amountErrors={amountErrors} lists={lists} />
        </Menu>
        {/* A plain link: the route streams a file download, there is nothing to prefetch. */}
        <a
          href={transactionsExportHref(values)}
          download
          className={GHOST_BUTTON_CLASS}
          title="Every Transaction matching the filters, for Excel"
        >
          Export CSV
        </a>
      </div>
      <DatePresets values={values} presets={presets} />
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-rule pt-3">
          <span className="text-xs text-muted">Filtered by</span>
          {chips.map((chip) => (
            <Link
              key={chip.label}
              href={chip.href}
              aria-label={`Remove filter ${chip.label}`}
              className={FILTER_CHIP_CLASS}
            >
              {chip.label}
              <span aria-hidden="true">×</span>
            </Link>
          ))}
          <Link href="/transactions" className="ml-1 text-xs text-ink-soft underline">
            Clear all
          </Link>
        </div>
      )}
    </form>
  );
}

function DatePresets({ values, presets }: { values: SearchValues; presets: DatePreset[] }) {
  return (
    <div role="group" aria-label="Dates" className="flex flex-wrap items-center gap-1.5">
      {presets.map((preset) => {
        const isOn = values.from === preset.from && values.to === preset.to;
        return (
          <Link
            key={preset.label}
            href={transactionsHref({ ...values, from: preset.from, to: preset.to })}
            aria-current={isOn ? 'true' : undefined}
            className={CHOICE_PILL_CLASS[isOn ? 'on' : 'off']}
          >
            {preset.label}
          </Link>
        );
      })}
    </div>
  );
}

/** Every filter but the text search, in the "More filters" panel. */
interface MoreFiltersProps {
  values: SearchValues;
  amountErrors: AmountErrors;
  lists: ToolbarLists;
}

function MoreFilters({ values, amountErrors, lists }: MoreFiltersProps) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <DateFilter label="From" name="from" value={values.from} />
        <DateFilter label="To" name="to" value={values.to} />
      </div>
      <Select
        label="Account"
        name="accountId"
        value={values.accountId}
        options={lists.accounts.map((account) => [account.id, account.name])}
      />
      <Select
        label="Payee"
        name="payeeId"
        value={values.payeeId}
        options={lists.payees.map((payee) => [payee.id, payee.name])}
      />
      <CategorySelect value={values.categoryId} groups={lists.groups} />
      {/* Set only by a link (the Categories page); kept through a search, cleared by its chip. */}
      {values.groupId !== '' && <input type="hidden" name="groupId" value={values.groupId} />}
      <Select
        label="Group type"
        name="groupType"
        value={values.groupType}
        options={CATEGORY_GROUP_TYPES.map((type) => [type, CATEGORY_GROUP_TYPE_LABELS[type]])}
      />
      <Select
        label="Tag"
        name="tagId"
        value={values.tagId}
        options={lists.tags.map((tag) => [tag.id, tag.name])}
      />
      <Select
        label="Status"
        name="status"
        value={values.status}
        options={[
          ['imported', 'Imported'],
          ['manual', 'Manual'],
        ]}
      />
      {/* The direction holds the sign, so the amounts under it are typed as plain sizes. */}
      <Select
        label="Direction"
        name="direction"
        value={values.direction}
        allLabel="Both"
        options={Object.entries(DIRECTION_LABELS)}
      />
      <div className="grid grid-cols-2 gap-3">
        {(['amountMin', 'amountMax'] as const).map((field) => (
          <TextField
            key={field}
            label={AMOUNT_FIELD_LABELS[field]}
            name={field}
            value={values[field]}
            errorId={amountErrors[field] ? amountErrorId(field) : undefined}
          />
        ))}
      </div>
      {/* Under both fields, where a message has the panel's width; each field points to its own. */}
      {(['amountMin', 'amountMax'] as const).map(
        (field) =>
          amountErrors[field] && (
            <p key={field} id={amountErrorId(field)} className="text-sm text-negative">
              {AMOUNT_FIELD_LABELS[field]}: {amountErrors[field]}
            </p>
          ),
      )}
      <Select
        label="Transfers"
        name="transfer"
        value={values.transfer}
        allLabel="Included"
        options={[
          ['only', 'Only Transfers'],
          ['exclude', 'Excluded'],
        ]}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="unclassified"
          value="true"
          defaultChecked={values.unclassified === 'true'}
        />
        Unclassified only
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="fxRate"
          value="missing"
          defaultChecked={values.fxRate === 'missing'}
        />
        No FX rate yet
      </label>
      <button type="submit" className={PRIMARY_BUTTON_CLASS}>
        Apply filters
      </button>
    </>
  );
}

/** A date bound, typed in the user's date format (F17), with the calendar behind a button. */
function DateFilter({ label, name, value }: { label: string; name: string; value: string }) {
  return (
    <div className={FIELD}>
      <label htmlFor={fieldId(name)} className={LABEL}>
        {label}
      </label>
      <DateField id={fieldId(name)} label={label} name={name} value={value} className={INPUT} />
    </div>
  );
}

const amountErrorId = (field: AmountField) => `${fieldId(field)}-error`;

interface TextFieldProps {
  label: string;
  name: string;
  value: string;
  type?: string;
  placeholder?: string;
  /** The id of the message saying why its value can't be read, if it can't. */
  errorId?: string;
}

function TextField({ label, name, value, type = 'text', placeholder, errorId }: TextFieldProps) {
  return (
    <div className={FIELD}>
      <label htmlFor={fieldId(name)} className={LABEL}>
        {label}
      </label>
      <input
        id={fieldId(name)}
        name={name}
        type={type}
        defaultValue={value}
        placeholder={placeholder}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        className={errorId ? INVALID_INPUT : INPUT}
      />
    </div>
  );
}

interface SelectProps {
  label: string;
  name: string;
  value: string;
  options: (readonly [value: string, text: string])[];
  allLabel?: string;
}

function Select({ label, name, value, options, allLabel = 'All' }: SelectProps) {
  return (
    <div className={FIELD}>
      <label htmlFor={fieldId(name)} className={LABEL}>
        {label}
      </label>
      <select id={fieldId(name)} name={name} defaultValue={value} className={INPUT}>
        <option value="">{allLabel}</option>
        {options.map(([optionValue, text]) => (
          <option key={optionValue} value={optionValue}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

function CategorySelect({ value, groups }: { value: string; groups: CategoryGroup[] }) {
  return (
    <div className={FIELD}>
      <label htmlFor={fieldId('categoryId')} className={LABEL}>
        Category
      </label>
      <select id={fieldId('categoryId')} name="categoryId" defaultValue={value} className={INPUT}>
        <option value="">All</option>
        {groups.map((group) => (
          <optgroup key={group.id} label={group.name}>
            {group.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
