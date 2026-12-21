import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { RecordDatedValueForm } from '@/components/dated-values/dated-value-forms';
import { DatedValuesSection } from '@/components/dated-values/dated-values-section';
import { DateField } from '@/components/date-field';
import { Button } from '@/components/ui/button';
import { TitleRow } from '@/components/title-row';
import {
  BADGE_CLASS,
  GROUP_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  LINK_BUTTON_CLASS,
  PAGE_TITLE_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { wholeChf } from '@/lib/real-estate/format';
import { REAL_ESTATE_SECTION_HREF, realEstatePath } from '@/lib/real-estate/links';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { NotFoundError } from '@/server/services/errors';
import { BASE_CURRENCY } from '@/lib/currency';
import { swissToday } from '@/server/services/fx/dates';
import { getRealEstateSummary, type RealEstateSummary } from '@/server/services/mortgages';
import { deleteValuationAction, recordValuationAction, updateValuationAction } from '../actions';
import { DeleteRealEstateButton, RenameRealEstateForm } from '../real-estate-forms';
import { realEstateDateOf, realEstateHref, VALUATION_NOUN, type RealEstateParams } from '../view';
import { EquityFigures, SecuredMortgagesSection } from './secured-mortgages';
import { NAV_BACK, NavTransition } from '@/components/nav-transition';

export const metadata: Metadata = { title: 'Real Estate · Finance Manager' };

interface RealEstatePageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<RealEstateParams>;
}

async function loadRealEstate(id: string, date: string): Promise<RealEstateSummary> {
  try {
    return await getRealEstateSummary(await getServiceContext(), id, { date });
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/**
 * A Real Estate page (ADR-0045): its value, Equity and Loan-to-value on the page's date (`?date=`,
 * today when absent), the Mortgages secured on it with their Outstanding balances, then its
 * Valuations, newest first, each with its change since the one before, to edit and delete. A
 * Valuation is added from the Add button, in the Add drawer (`?add=valuation`, ADR-0046).
 */
export default async function RealEstatePage({ params, searchParams }: RealEstatePageProps) {
  const { id } = await params;
  const today = swissToday();
  const date = realEstateDateOf(await searchParams, today);
  const [summary, fmt] = await Promise.all([loadRealEstate(id, date), getFormatter()]);

  return (
    <NavTransition>
      <section className="flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <Link
            transitionTypes={NAV_BACK}
            href={REAL_ESTATE_SECTION_HREF}
            className="self-start text-sm text-muted hover:underline"
          >
            ← Mortgages
          </Link>
          <TitleRow aside={<AddButton choices={[{ kind: 'valuation', item: 'Valuation' }]} />}>
            <h1 className={PAGE_TITLE_CLASS}>{summary.name}</h1>
          </TitleRow>
          <DateControl id={summary.id} date={date} today={today} />
        </header>
        <div className="flex flex-wrap gap-x-10 gap-y-4">
          <Value summary={summary} today={today} fmt={fmt} />
          <EquityFigures summary={summary} fmt={fmt} />
        </div>
        <SecuredMortgagesSection summary={summary} fmt={fmt} />
        <DatedValuesSection
          noun={VALUATION_NOUN}
          values={summary.valuations}
          update={updateValuationAction}
          remove={deleteValuationAction}
          isWhole
          fmt={fmt}
        />
        <section aria-labelledby="manage" className="flex flex-col gap-3">
          <h2 id="manage" className={SECTION_TITLE_CLASS}>
            Manage
          </h2>
          <RenameRealEstateForm realEstate={summary} />
          <DeleteRealEstateButton realEstate={summary} />
        </section>
        <AddDrawer
          kind="valuation"
          title="Add Valuation"
          description={`What ${summary.name} is worth on a date, in ${BASE_CURRENCY}.`}
        >
          <RecordDatedValueForm
            noun={VALUATION_NOUN}
            owner={{ label: 'Real Estate', name: summary.name }}
            action={recordValuationAction.bind(null, summary.id)}
            hint="Zero records a sale."
          />
        </AddDrawer>
      </section>
    </NavTransition>
  );
}

// The date field and its button share a height; on a touch screen they grow to 44px tall
// (ADR-0034).
const TOUCH_HEIGHT = 'pointer-coarse:min-h-11';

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
      <label htmlFor="value-date" className="text-muted">
        Value on
      </label>
      <DateField
        id="value-date"
        label="Value on"
        name="date"
        value={date}
        required
        className={TOUCH_HEIGHT}
      />
      <Button type="submit" variant="secondary" className={TOUCH_HEIGHT}>
        Show value
      </Button>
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
      ? 'No Valuation yet.'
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
