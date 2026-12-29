import { FILTER_BOX_CLASS, Toolbar } from '@/components/toolbar';
import Link from 'next/link';
import { ChoiceField } from '@/components/choice-field';
import { DateField } from '@/components/date-field';
import { OpeningPageFields } from '@/components/opening-page-link';
import { Menu } from '@/components/menu';
import {
  FILTER_CHIP_CLASS,
  GHOST_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  CHECK_LABEL_CLASS,
  SEGMENT_CLASS,
  SEGMENTED_CONTROL_CLASS,
} from '@/components/surface';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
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
  type ListValues,
} from './search';
import {
  clearedFiltersHref,
  datePresets,
  DIRECTION_LABELS,
  filterChips,
  moreFiltersCount,
  type DatePreset,
} from './toolbar';

/** A field whose value can't be read: edged in the negative tone, next to its message. */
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
  values: ListValues;
  /** Amount fields that can't be read: the "More filters" panel opens with them marked. */
  amountErrors: AmountErrors;
  lists: ToolbarLists;
  fmt: Formatter;
}

/**
 * The search form as a toolbar above the list: a GET form, so every search is a URL. The text
 * search leads; every other filter waits under "More filters" and still submits with it. It waits
 * for Search, as the server reads every Transaction. The date presets and the active filters' chips below are links to the list they make.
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
      className="relative z-20 flex flex-col gap-2"
    >
      <OpeningPageFields origin={values.origin ?? null} />
      <Toolbar
        end={
          // A plain link: the route streams a file download, there is nothing to prefetch.
          <a
            href={transactionsExportHref(values)}
            download
            className={SECONDARY_BUTTON_CLASS}
            title="Every Transaction matching the filters, for Excel"
          >
            Export CSV
          </a>
        }
      >
        <label className={FILTER_BOX_CLASS}>
          <span className="sr-only">Search</span>
          <Input
            name="text"
            defaultValue={values.text}
            placeholder="Search description, name, reference"
            className="w-full"
          />
        </label>
        <button type="submit" className={SECONDARY_BUTTON_CLASS}>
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
        <DatePresets values={values} presets={presets} />
      </Toolbar>
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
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
          <Link href={clearedFiltersHref(values)} className={GHOST_BUTTON_CLASS}>
            Clear all
          </Link>
        </div>
      )}
    </form>
  );
}

function DatePresets({ values, presets }: { values: ListValues; presets: DatePreset[] }) {
  return (
    <div
      role="group"
      aria-label="Dates"
      // A row of its own on a phone, under the buttons, folding where it is too narrow for it.
      className={`${SEGMENTED_CONTROL_CLASS} max-sm:order-last max-sm:flex-wrap max-sm:[&>a]:px-1.5`}
    >
      {presets.map((preset) => {
        const isOn = values.from === preset.from && values.to === preset.to;
        return (
          <Link
            key={preset.label}
            href={transactionsHref({ ...values, from: preset.from, to: preset.to })}
            aria-current={isOn ? 'true' : undefined}
            className={`touch-target ${SEGMENT_CLASS[isOn ? 'on' : 'off']}`}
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
  values: ListValues;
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
      <label className={CHECK_LABEL_CLASS}>
        <Checkbox
          name="unclassified"
          value="true"
          defaultChecked={values.unclassified === 'true'}
        />
        Unclassified only
      </label>
      <label className={CHECK_LABEL_CLASS}>
        <Checkbox name="fxRate" value="missing" defaultChecked={values.fxRate === 'missing'} />
        No FX rate yet
      </label>
      <Button type="submit">Apply filters</Button>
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
      <DateField id={fieldId(name)} label={label} name={name} value={value} className="w-full" />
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
      <Input
        id={fieldId(name)}
        name={name}
        type={type}
        defaultValue={value}
        placeholder={placeholder}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        className="w-full"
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
    <ChoiceField
      label={label}
      labelClassName={LABEL}
      name={name}
      defaultValue={value}
      options={[
        { value: '', label: allLabel },
        ...options.map(([optionValue, text]) => ({ value: optionValue, label: text })),
      ]}
    />
  );
}

function CategorySelect({ value, groups }: { value: string; groups: CategoryGroup[] }) {
  return (
    <ChoiceField
      label="Category"
      labelClassName={LABEL}
      name="categoryId"
      defaultValue={value}
      options={[
        { value: '', label: 'All' },
        ...groups.flatMap((group) =>
          group.categories.map((category) => ({
            value: category.id,
            label: category.name,
            group: group.name,
          })),
        ),
      ]}
    />
  );
}
