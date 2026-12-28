import { isPlainKeyPress, type ListStepKeyEvent } from '@/lib/list-step-keys';
import { addDays, dateParts, isoDate, monthIndex, monthsEarlier, monthStart } from '@/lib/dates';
import { MONTH_NAMES } from '@/lib/format';
import type { DateSpan } from '@/server/services/reporting/periods';
import type { TimeAxis } from '@/lib/reporting/axes';

/**
 * The Period Analytics is read over (GLOSSARY: Period, Period preset; ADR-0016): a start date, chosen
 * by a Period preset or typed in, and today as its end, always. Pure, so the page, its links and
 * the Analytics service share it.
 */

/** What a Period preset is compared with (GLOSSARY: Comparison period). */
export type PresetComparison =
  /** As many days just before the Period. */
  | { kind: 'daysBefore' }
  /** The same stretch of the previous calendar quarter. */
  | { kind: 'previousQuarterToDate' }
  /** The same dates as many calendar years earlier as the Period reads. */
  | { kind: 'yearsEarlier'; years: number };

/**
 * One Period preset: its name on `today`, the start date it gives on `today` (null for the first
 * Transaction's date, wherever it falls), what it is compared with.
 */
interface PresetRule {
  label: (today: string) => string;
  start: (today: string) => string | null;
  comparison: PresetComparison;
}

const MONTHS_PER_QUARTER = 3;
const DAYS_BEFORE: PresetComparison = { kind: 'daysBefore' };

/** The `days` days up to today: "Last 30 days". */
const rollingDays = (days: number): PresetRule => ({
  label: () => `Last ${days} days`,
  start: (today) => addDays(today, 1 - days),
  comparison: DAYS_BEFORE,
});

/** The `months` months up to today: the same date that many months earlier, then the day after. */
const rollingMonths = (months: number): PresetRule => ({
  label: () => `Last ${months} months`,
  // A day past the shorter month's end falls back to its last (31 August → 28 February).
  start: (today) => addDays(monthsEarlier(today, months), 1),
  comparison: DAYS_BEFORE,
});

/** The year this calendar year to date and the `last` whole ones before it start in. */
const firstYear = (today: string, last: number): number => dateParts(today).year - last;

/**
 * This calendar year to date and the `last` whole ones before it: "Year to date" alone, else named
 * by the year it starts in ("Since 2025"), which moves on each New Year as its start does.
 */
const yearsToDate = (last: number): PresetRule => ({
  label: (today) => (last === 0 ? 'Year to date' : `Since ${firstYear(today, last)}`),
  start: (today) => isoDate({ year: firstYear(today, last), month: 1, day: 1 }),
  comparison: { kind: 'yearsEarlier', years: last + 1 },
});

/**
 * Every Period preset, in the control's order: adding one is an entry here, and the compiler
 * asks for nothing else.
 */
const PRESET_RULES = {
  'rolling-30-days': rollingDays(30),
  'rolling-60-days': rollingDays(60),
  'rolling-90-days': rollingDays(90),
  'quarter-to-date': {
    label: () => 'Quarter to date',
    start: (today) => {
      const month = monthIndex(today);
      return monthStart(month - (month % MONTHS_PER_QUARTER));
    },
    comparison: { kind: 'previousQuarterToDate' },
  },
  'rolling-6-months': rollingMonths(6),
  'year-to-date': yearsToDate(0),
  'rolling-12-months': rollingMonths(12),
  'this-year-and-last-1': yearsToDate(1),
  'this-year-and-last-2': yearsToDate(2),
  'this-year-and-last-3': yearsToDate(3),
  'this-year-and-last-4': yearsToDate(4),
  'all-time': {
    label: () => 'All time',
    // The first Transaction's date, so the Period moves with it; its Intervals follow its length.
    start: () => null,
    comparison: DAYS_BEFORE,
  },
} as const satisfies Record<string, PresetRule>;

export type PeriodPreset = keyof typeof PRESET_RULES;

export const PERIOD_PRESETS = Object.keys(PRESET_RULES) as readonly PeriodPreset[];

/**
 * A preset's name on `today` ("Last 90 days", "Since 2025"). Its slug never changes, so links and
 * pins outlive a name that moves on with the year.
 */
export const presetLabel = (preset: PeriodPreset, today: string): string =>
  PRESET_RULES[preset].label(today);

/** Every preset's name on `today`, for a control that lists them. */
export function presetLabels(today: string): Record<PeriodPreset, string> {
  return Object.fromEntries(
    PERIOD_PRESETS.map((preset) => [preset, presetLabel(preset, today)]),
  ) as Record<PeriodPreset, string>;
}

/**
 * The presets the Period control puts one tap away, in its order, with the short names its
 * segments show (the full name is each one's accessible name). Every other preset waits under
 * More (ADR-0025).
 */
const QUICK_SHORT_LABELS = {
  'rolling-30-days': '30D',
  'rolling-90-days': '90D',
  'year-to-date': 'YTD',
  'rolling-12-months': '12M',
  'all-time': 'All',
} as const satisfies Partial<Record<PeriodPreset, string>>;

export type QuickPeriodPreset = keyof typeof QUICK_SHORT_LABELS;

export const QUICK_PERIOD_PRESETS = Object.keys(QUICK_SHORT_LABELS) as readonly QuickPeriodPreset[];

export const presetShortLabel = (preset: QuickPeriodPreset): string => QUICK_SHORT_LABELS[preset];

export function isQuickPeriodPreset(preset: PeriodPreset): preset is QuickPeriodPreset {
  return Object.hasOwn(QUICK_SHORT_LABELS, preset);
}

/** The presets under the Period control's More, in the presets' order. */
export const MORE_PERIOD_PRESETS: readonly PeriodPreset[] = PERIOD_PRESETS.filter(
  (preset) => !isQuickPeriodPreset(preset),
);

export function isPeriodPreset(value: unknown): value is PeriodPreset {
  return (PERIOD_PRESETS as readonly unknown[]).includes(value);
}

/** What a preset's Period is compared with, when read from the start the preset gives. */
export const presetComparison = (preset: PeriodPreset): PresetComparison =>
  PRESET_RULES[preset].comparison;

/** A Period chosen by preset: it moves with today. The only kind the page's control chooses. */
export interface PresetPeriod {
  kind: 'preset';
  preset: PeriodPreset;
}

/**
 * How a Period was chosen: a preset moves with today, a custom start date stays put. A custom one
 * is only read internally now (the spending insight's months); the page never chooses one.
 */
export type Period = PresetPeriod | { kind: 'custom'; from: string };

/** The Period a preset chooses. */
export const presetPeriod = (preset: PeriodPreset): PresetPeriod => ({ kind: 'preset', preset });

/**
 * The start date a preset gives on `today`, given the first Transaction's date (`dataStart`, null
 * when there is none): All time starts there, or today when there is none.
 */
const presetStart = (preset: PeriodPreset, today: string, dataStart: string | null): string =>
  PRESET_RULES[preset].start(today) ?? dataStart ?? today;

/**
 * The first day a Period gives on `today`, as chosen: its preset's start, or the typed date. All
 * time's is the first Transaction's date (`dataStart`), or today when there is none.
 */
export function periodStart(
  period: Period,
  today: string,
  dataStart: string | null = null,
): string {
  return period.kind === 'custom' ? period.from : presetStart(period.preset, today, dataStart);
}

/**
 * Whether a Period read over `dates` is read from the start its preset gives on `dates.to`: never
 * for a custom one, always for All time (which starts at the data), and for any other preset
 * unless its start was cut to the data.
 */
export function isReadFromPresetStart(
  period: Period,
  { from, to }: DateSpan,
): period is PresetPeriod {
  if (period.kind !== 'preset') return false;
  const start = PRESET_RULES[period.preset].start(to);
  return start === null || start === from;
}

/**
 * A start date cut to the data: moved up to the first Transaction's date (`dataStart`, null when
 * there is none) when earlier, so no empty intervals come before the data, but never past today,
 * since a Period always ends today.
 */
function clampedStart(start: string, dataStart: string | null, today: string): string {
  if (dataStart === null) return start;
  const earliest = dataStart > today ? today : dataStart;
  return start < earliest ? earliest : start;
}

/** The first day a Period is read from on `today`: its start, cut to the data (`clampedStart`). */
export function readStart(period: Period, today: string, dataStart: string | null): string {
  return clampedStart(periodStart(period, today, dataStart), dataStart, today);
}

/**
 * Each preset's start date on `today`, cut to the data as it is read (`clampedStart`): what the
 * control fills in when one is picked.
 */
export function presetStarts(
  today: string,
  dataStart: string | null = null,
): Record<PeriodPreset, string> {
  return Object.fromEntries(
    PERIOD_PRESETS.map((preset) => [
      preset,
      clampedStart(presetStart(preset, today, dataStart), dataStart, today),
    ]),
  ) as Record<PeriodPreset, string>;
}

/** The longest Periods read by month, then by quarter, in calendar months reached. */
const MAX_MONTHLY_MONTHS = 13;
const MAX_QUARTERLY_MONTHS = 24;

/** How many calendar months a stretch of days reaches into, both ends included. */
const monthsReached = (from: string, to: string): number => monthIndex(to) - monthIndex(from) + 1;

/** The grain a Period from `from` to `to` is split by: it follows from its length. */
export function periodGrain(from: string, to: string): TimeAxis {
  const months = monthsReached(from, to);
  if (months <= MAX_MONTHLY_MONTHS) return 'month';
  return months <= MAX_QUARTERLY_MONTHS ? 'quarter' : 'year';
}

/** The Period Analytics opens on: Last 12 months, as the former Month view read. */
export const DEFAULT_PERIOD: PresetPeriod = presetPeriod('rolling-12-months');

/** The search parameters a Period is read from. */
export interface PeriodParams {
  period?: string | string[];
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * The Period in Analytics' URL: `period=<slug>` gives that preset; anything else is the default.
 * A start date is no longer typed in, so a former `from` reads as nothing here (`legacyPeriod`
 * redirects it).
 */
export function periodFromParams(params: PeriodParams): PresetPeriod {
  const slug = first(params.period);
  return isPeriodPreset(slug) ? presetPeriod(slug) : DEFAULT_PERIOD;
}

/**
 * The `period` the URL gave that names no preset, which the page fell back from to Last 12
 * months, so it can say so; null when it names one, or gives none (a bare visit, an empty value).
 * A former Period view's (`month`, `quarter`, `year`) never reaches the page: it is redirected.
 */
export function unknownPeriod(params: PeriodParams): string | null {
  const slug = first(params.period);
  return slug && !isPeriodPreset(slug) ? slug : null;
}

/** The nearest preset of each former Period view (`?period=month`), which the page redirects to. */
const LEGACY_PRESETS: ReadonlyMap<string | undefined, PeriodPreset> = new Map([
  ['month', 'rolling-12-months'],
  ['quarter', 'this-year-and-last-1'],
  ['year', 'this-year-and-last-4'],
]);

/**
 * The search parameters of a former link: a Period view's `period`, a Span's `span`, or a typed
 * start date's `from`.
 */
export interface LegacyPeriodParams {
  period?: string | string[];
  span?: string | string[];
  from?: string | string[];
}

/**
 * The Period a former link stands for, which the page redirects to: a former Period view's
 * nearest preset (`?period=month`), the preset a former Span named (`?span=<slug>`), or the
 * default for a former custom start date (`?from=YYYY-MM-DD`), each when no preset `period` is
 * sent beside it. None for a current link, or a missing or unknown value.
 */
export function legacyPeriod({ period, span, from }: LegacyPeriodParams): Period | null {
  const value = first(period);
  if (isPeriodPreset(value)) return null;
  const preset = LEGACY_PRESETS.get(value);
  if (preset !== undefined) return presetPeriod(preset);
  const slug = first(span);
  if (isPeriodPreset(slug)) return presetPeriod(slug);
  return first(from) === undefined ? null : DEFAULT_PERIOD;
}

/**
 * The sections of Analytics that can be pinned to their own Card Period (GLOSSARY: Card Period,
 * ADR-0018), in the page's order, each by the search parameter its pin travels in. The Key
 * figures, the spending insight, the most recent Transactions and the Account balances have none.
 * Categories per interval moved to a page of its own, read over that page's Period, so a former
 * `categories-per-interval` pin is dropped like any unknown parameter. So are a former
 * `income-and-expense-per-interval` or `net-cash-flow` pin: those Cards were folded into Profit
 * per interval (ADR-0030).
 */
export const PINNABLE_SECTIONS = [
  'income-vs-expense',
  'capital-movements',
  'income-by-category',
  'spending-by-category',
  'profit-and-loss',
  'profit-per-interval',
  'eur-fx-rate',
] as const;

export type PinnableSection = (typeof PINNABLE_SECTIONS)[number];

/** The Card Periods: each pinned section's Period preset. An unpinned section has no entry. */
export type CardPeriods = Partial<Readonly<Record<PinnableSection, PeriodPreset>>>;

/** Analytics as its URL reads it: the page's Period and its Cards' pins. */
export interface AnalyticsPage {
  period: Period;
  cardPeriods: CardPeriods;
  /**
   * Set when Analytics' figures are read on Financial health instead (GLOSSARY): every link made
   * for this page then leads back there.
   */
  readOn?: 'financialHealth';
}

/** No pins: every Card follows the page's Period, as on a bare visit. */
export const NO_PINS: CardPeriods = {};

/** The search parameters the Card Periods are read from: one per pinnable section. */
export type CardPeriodParams = Readonly<Record<string, string | string[] | undefined>>;

/**
 * The Card Periods in Analytics' URL: `<section>=<slug>` pins that section to that preset. Any
 * other parameter, a section that can't be pinned, or a value that is no Period preset is dropped.
 */
export function cardPeriodsFromParams(params: CardPeriodParams): CardPeriods {
  return Object.fromEntries(
    PINNABLE_SECTIONS.flatMap((section) => {
      const slug = first(params[section]);
      return isPeriodPreset(slug) ? [[section, slug] as const] : [];
    }),
  );
}

/** A pin the URL gave that names no preset, so its Card follows the page's Period instead. */
export interface UnknownCardPeriod {
  section: PinnableSection;
  slug: string;
}

/** The pins that name no preset (`cardPeriodsFromParams` drops them), so the page can say so. */
export function unknownCardPeriods(params: CardPeriodParams): UnknownCardPeriod[] {
  return PINNABLE_SECTIONS.flatMap((section) => {
    const slug = first(params[section]);
    return slug && !isPeriodPreset(slug) ? [{ section, slug }] : [];
  });
}

/** The Card Periods with one section pinned to `preset`, or unpinned ("Same as page") for null. */
export function withCardPeriod(
  pins: CardPeriods,
  section: PinnableSection,
  preset: PeriodPreset | null,
): CardPeriods {
  const { [section]: _dropped, ...others } = pins;
  return preset === null ? others : { ...others, [section]: preset };
}

/** The Card Periods as search parameters: each pin by its section, in the page's order. */
export function cardPeriodsToParams(pins: CardPeriods): URLSearchParams {
  return new URLSearchParams(
    PINNABLE_SECTIONS.flatMap((section) => {
      const preset = pins[section];
      return preset === undefined ? [] : [[section, preset]];
    }),
  );
}

/**
 * Analytics' page as search parameters, `period` for a preset, `from` for a custom start date,
 * then each pin by its section (`cardPeriodsToParams`). Nothing is dropped: a pin equal to the
 * Period stays.
 */
export function periodToParams({ period, cardPeriods }: AnalyticsPage): URLSearchParams {
  return new URLSearchParams([
    period.kind === 'preset' ? ['period', period.preset] : ['from', period.from],
    ...cardPeriodsToParams(cardPeriods),
  ]);
}

/** A page read over a Period (Analytics or Categories per interval), with the Cards' pins. */
export function periodPageHref(path: string, page: AnalyticsPage): string {
  return `${path}?${periodToParams(page)}`;
}

/** Analytics read over a Period, with its Cards' pins. */
export function analyticsHref(page: AnalyticsPage): string {
  return periodPageHref('/analytics', page);
}

/** Categories per interval's page (GLOSSARY): Analytics' sibling, under its path. */
export const CATEGORIES_PER_INTERVAL_PATH = '/analytics/categories';

/**
 * The Intervals a reader can choose to split Categories per interval by (GLOSSARY: Interval).
 * None chosen, the grain follows from the Period's length (`periodGrain`).
 */
export const INTERVAL_GRAINS = ['month', 'quarter', 'year'] as const;
export type IntervalGrain = (typeof INTERVAL_GRAINS)[number];

const isIntervalGrain = (value: unknown): value is IntervalGrain =>
  INTERVAL_GRAINS.includes(value as IntervalGrain);

/** The search parameter an Interval is chosen by. */
export interface IntervalParams {
  interval?: string | string[];
}

/** The Interval the URL's `interval` chooses; undefined when it chooses none it knows. */
export function intervalFromParams(params: IntervalParams): IntervalGrain | undefined {
  const value = first(params.interval);
  return isIntervalGrain(value) ? value : undefined;
}

/**
 * Categories per interval read over a Period preset, split by `interval` when one is chosen (its
 * `interval` parameter), else by the grain the Period's length gives.
 */
export function categoriesPerIntervalHref(period: PresetPeriod, interval?: IntervalGrain): string {
  return `${CATEGORIES_PER_INTERVAL_PATH}?${categoriesPerIntervalParams(period, interval)}`;
}

/** Categories per interval's parameters: its Period, then any Interval chosen. */
export function categoriesPerIntervalParams(
  period: PresetPeriod,
  interval?: IntervalGrain,
): URLSearchParams {
  return new URLSearchParams([
    ['period', period.preset],
    ...(interval ? [['interval', interval]] : []),
  ]);
}

/** Analytics over a Period, no Card pinned: what a bare visit or a former link reads. */
export const unpinnedPage = (period: Period): AnalyticsPage => ({ period, cardPeriods: NO_PINS });

/**
 * A preset's name at the end of a sentence ("no expense …"): "in the last 30 days", "in the
 * quarter to date", "since 2025", "so far" for All time.
 */
export function presetNameInSentence(name: string): string {
  const lower = name.charAt(0).toLowerCase() + name.slice(1);
  if (lower === 'all time') return 'so far';
  return lower.startsWith('since ') ? lower : `in the ${lower}`;
}

/**
 * When a section reads, in a sentence: a pinned Card Period by its preset's name
 * (`presetNameInSentence`), "in this Period" while it follows the page's (no name).
 */
export function sectionPeriodInSentence(periodName: string | null | undefined): string {
  return periodName ? presetNameInSentence(periodName) : 'in this Period';
}

/** How a Period was chosen, in words on `today`: its preset's name, or Custom. */
export function periodLabel(period: Period, today: string): string {
  return period.kind === 'preset' ? presetLabel(period.preset, today) : 'Custom';
}

/**
 * What a figure over a Period read over `dates` is captioned with: its preset's name ("Last 90
 * days", "All time"), or its start date to today ("1 Jan 2024 – today") for a custom Period, or a
 * preset read from a later start than it gives (cut to the data).
 */
export function periodCaption(period: Period, dates: DateSpan, write?: DateWriter): string {
  return isReadFromPresetStart(period, dates)
    ? presetLabel(period.preset, dates.to)
    : `${write?.(dates.from) ?? dayInWords(dates.from, true)} – today`;
}

/** A day in words: "25 Aug", with its year when asked. */
export function dayInWords(iso: string, withYear = false): string {
  const { year, month, day } = dateParts(iso);
  const words = `${day} ${MONTH_NAMES[month - 1]}`;
  return withYear ? `${words} ${year}` : words;
}

/** Writes a full date in the user's format: a page passes `fmt.date`. */
export type DateWriter = (iso: string) => string;

/**
 * A Period's dates: "25.08.2026 – 22.11.2026" as `write` writes them, or, for a text with no
 * display settings (the Critique prompt), in words: "25 Aug – 22 Nov 2026", the first year only
 * when it differs.
 */
export function periodDates({ from, to }: DateSpan, write?: DateWriter): string {
  if (write) return from === to ? write(to) : `${write(from)} – ${write(to)}`;
  if (from === to) return dayInWords(to, true);
  return `${dayInWords(from, from.slice(0, 4) !== to.slice(0, 4))} – ${dayInWords(to, true)}`;
}

/**
 * The quick preset a key picks (ADR-0035): 1 to 5 for 30D, 90D, YTD, 12M and All, in the order
 * the Period control shows them; null for any other key, with a modifier held, or while typing
 * in a field (`isPlainKeyPress`), so a browser shortcut or a typed digit is never taken.
 */
export function quickPresetForKey(event: ListStepKeyEvent): PeriodPreset | null {
  if (!isPlainKeyPress(event) || !/^[1-9]$/.test(event.key)) return null;
  return QUICK_PERIOD_PRESETS[Number(event.key) - 1] ?? null;
}

/** The key that picks a quick preset, for its hint ("2" for Last 90 days); null for the others. */
export function shortcutForPreset(preset: PeriodPreset): string | null {
  const index = (QUICK_PERIOD_PRESETS as readonly PeriodPreset[]).indexOf(preset);
  return index < 0 ? null : String(index + 1);
}

/**
 * Each preset's dates on `today`, cut to the data as each is read (`presetStarts`): what
 * the page's header says the moment a preset is picked, before its page arrives.
 */
export function presetDates(
  today: string,
  dataStart: string | null = null,
  write?: DateWriter,
): Record<PeriodPreset, string> {
  const starts = presetStarts(today, dataStart);
  return Object.fromEntries(
    PERIOD_PRESETS.map((preset) => [
      preset,
      periodDates({ from: starts[preset], to: today }, write),
    ]),
  ) as Record<PeriodPreset, string>;
}
