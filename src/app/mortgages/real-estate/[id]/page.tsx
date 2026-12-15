import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { INPUT_CLASS } from '@/components/form';
import {
  BADGE_CLASS,
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  LINK_BUTTON_CLASS,
  PAGE_TITLE_CLASS,
  SECONDARY_BUTTON_CLASS,
  SECTION_TITLE_CLASS,
  SMALL_BUTTON_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { REAL_ESTATE_SECTION_HREF } from '@/lib/real-estate/links';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { NotFoundError } from '@/server/services/errors';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import { swissToday } from '@/server/services/fx/dates';
import {
  getRealEstate,
  type RealEstateSummary,
  type ValuationChange,
} from '@/server/services/real-estate';
import { HEAD_CELL, NUMBER_CELL, NUMBER_HEAD_CELL } from '../../[id]/table-cells';
import {
  DeleteRealEstateButton,
  DeleteValuationButton,
  EditValuationForm,
  RecordValuationForm,
  RenameRealEstateForm,
} from '../real-estate-forms';
import { realEstateDateOf, realEstateHref, realEstatePath, type RealEstateParams } from '../view';
import { EquityFigures, SecuredMortgagesSection } from './secured-mortgages';

export const metadata: Metadata = { title: 'Real Estate · Finance Manager' };

interface RealEstatePageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<RealEstateParams>;
}

async function loadRealEstate(id: string, date: string): Promise<RealEstateSummary> {
  try {
    return await getRealEstate(await getServiceContext(), id, { date });
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/** Whole CHF, as every Real Estate amount is shown. */
const wholeChf = (minor: number, fmt: Formatter): string =>
  fmt.amount(minor, { currency: BASE_CURRENCY, isWhole: true });

/**
 * A Real Estate page (ADR-0045): its value, Equity and Loan-to-value on the page's date (`?date=`,
 * today when absent), the Mortgages secured on it with their Outstanding balances, then its
 * Valuations, newest first, each with its change since the one before, to add, edit and delete.
 */
export default async function RealEstatePage({ params, searchParams }: RealEstatePageProps) {
  const { id } = await params;
  const today = swissToday();
  const date = realEstateDateOf(await searchParams, today);
  const [summary, fmt] = await Promise.all([loadRealEstate(id, date), getFormatter()]);

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <div className="flex flex-col gap-1">
          <Link href={REAL_ESTATE_SECTION_HREF} className="text-sm text-muted hover:underline">
            ← Mortgages
          </Link>
          <h1 className={PAGE_TITLE_CLASS}>{summary.name}</h1>
        </div>
        <DateControl id={summary.id} date={date} today={today} />
      </header>
      <div className="flex flex-wrap gap-x-10 gap-y-4">
        <Value summary={summary} today={today} fmt={fmt} />
        <EquityFigures summary={summary} fmt={fmt} />
      </div>
      <SecuredMortgagesSection summary={summary} fmt={fmt} />
      <ValuationsSection summary={summary} fmt={fmt} />
      <section aria-labelledby="manage" className="flex flex-col gap-3">
        <h2 id="manage" className={SECTION_TITLE_CLASS}>
          Manage
        </h2>
        <RenameRealEstateForm realEstate={summary} />
        <DeleteRealEstateButton realEstate={summary} />
      </section>
    </section>
  );
}

// The shared input and secondary button, which share a height; on a touch screen they grow to
// 44px tall (ADR-0034).
const CONTROL = `${INPUT_CLASS} pointer-coarse:min-h-11`;
const SHOW_BUTTON = `${SECONDARY_BUTTON_CLASS} pointer-coarse:min-h-11`;

interface DateControlProps {
  id: string;
  date: string;
  today: string;
}

/** The `?date=` picker, a plain GET form; Today drops the date from the URL. */
function DateControl({ id, date, today }: DateControlProps) {
  return (
    <form
      method="get"
      action={realEstatePath(id)}
      aria-label="Value date"
      className="flex flex-wrap items-center gap-2 text-sm"
    >
      <label className="flex items-center gap-2">
        <span className="text-muted">Value on</span>
        <input type="date" name="date" required defaultValue={date} className={CONTROL} />
      </label>
      <button type="submit" className={SHOW_BUTTON}>
        Show value
      </button>
      {date !== today && (
        <Link
          href={realEstateHref(id, today, today)}
          className={`touch-target ${LINK_BUTTON_CLASS}`}
        >
          Today
        </Link>
      )}
    </form>
  );
}

interface ValueProps {
  summary: RealEstateSummary;
  today: string;
  fmt: Formatter;
}

/** The Real Estate's value on the page's date: its latest Valuation then, nothing before any. */
function Value({ summary, today, fmt }: ValueProps) {
  const label = summary.date === today ? 'Value today' : `Value on ${fmt.date(summary.date)}`;
  const note =
    summary.valuations.length === 0
      ? 'No Valuation yet. Add one below.'
      : summary.valuations.at(-1)!.date > summary.date
        ? 'Before its first Valuation.'
        : null;
  return (
    <div role="group" aria-labelledby="value" className="flex flex-col gap-1">
      <span id="value" className={`${GROUP_LABEL_CLASS} flex items-center gap-2`}>
        {label}
        {summary.isSold && <span className={BADGE_CLASS.neutral}>Sold</span>}
      </span>
      <span className={HEADLINE_AMOUNT_CLASS}>{wholeChf(summary.valueMinor, fmt)}</span>
      {note && <span className="text-sm text-muted">{note}</span>}
    </div>
  );
}

interface ValuationsSectionProps {
  summary: RealEstateSummary;
  fmt: Formatter;
}

/** The Valuations, newest first, each to edit or delete, and a form to add one. */
function ValuationsSection({ summary, fmt }: ValuationsSectionProps) {
  return (
    <section aria-labelledby="valuations" className="flex flex-col gap-3">
      <h2 id="valuations" className={SECTION_TITLE_CLASS}>
        Valuations
      </h2>
      {summary.valuations.length > 0 && (
        <div className={`${CARD_CLASS} overflow-x-auto`}>
          <table aria-label="Valuations" className="w-full text-sm">
            <thead className="border-b border-rule">
              <tr>
                <th className={HEAD_CELL}>Date</th>
                <th className={NUMBER_HEAD_CELL}>Valuation</th>
                <th className={NUMBER_HEAD_CELL}>Change</th>
                <th className={HEAD_CELL}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {summary.valuations.map((valuation) => (
                <ValuationRow key={valuation.id} valuation={valuation} fmt={fmt} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <RecordValuationForm realEstateId={summary.id} />
    </section>
  );
}

function ValuationRow({ valuation, fmt }: { valuation: ValuationChange; fmt: Formatter }) {
  return (
    <tr className="align-top">
      <td className="px-3 py-2 tabular-nums">{fmt.date(valuation.date)}</td>
      <td className={NUMBER_CELL}>{wholeChf(valuation.amountMinor, fmt)}</td>
      <td className={NUMBER_CELL}>
        <Change minor={valuation.changeMinor} fmt={fmt} />
      </td>
      <td className="px-3 py-2">
        <div className="flex flex-wrap items-start justify-end gap-3">
          <details className="group">
            <summary
              className={`${SMALL_BUTTON_CLASS} inline-block cursor-pointer list-none group-open:bg-sunken`}
            >
              Edit
            </summary>
            <div className="mt-3">
              <EditValuationForm valuation={valuation} />
            </div>
          </details>
          <DeleteValuationButton valuation={valuation} />
        </div>
      </td>
    </tr>
  );
}

/**
 * A change since the Valuation before, signed as amounts are written ("CHF +250", "CHF -250") and
 * coloured by its direction (docs/design-system.md, "Signed amounts"); a dash on the first.
 */
function Change({ minor, fmt }: { minor: number | null; fmt: Formatter }) {
  if (minor === null) return <span className="text-muted">—</span>;
  if (minor === 0) return <span className="text-muted">±0</span>;
  const tone = minor > 0 ? 'text-positive' : 'text-negative';
  const number = fmt.amount(minor, { isWhole: true });
  return <span className={tone}>{`${BASE_CURRENCY} ${minor > 0 ? '+' : ''}${number}`}</span>;
}
