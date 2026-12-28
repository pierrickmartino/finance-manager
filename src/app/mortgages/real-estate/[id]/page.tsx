import { KeyFigure, KeyFigures } from '@/components/key-figures';
import { OpeningPageFields, OpeningPageLink } from '@/components/opening-page-link';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { EditButton } from '@/components/edit-button';
import { EditDrawer } from '@/components/edit-drawer';
import { RecordDatedValueForm } from '@/components/dated-values/dated-value-forms';
import { DatedValuesSection } from '@/components/dated-values/dated-values-section';
import { DateField } from '@/components/date-field';
import { Button } from '@/components/ui/button';
import { BADGE_CLASS, LINK_BUTTON_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { wholeChf } from '@/lib/real-estate/format';
import { realEstatePath } from '@/lib/real-estate/links';
import { openingPageOf, withOrigin, type DrillOrigin } from '@/lib/reporting/drill-origin';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { namedMetadata } from '@/server/page-metadata';
import { NotFoundError } from '@/server/services/errors';
import { BASE_CURRENCY } from '@/lib/currency';
import { swissToday } from '@/server/services/fx/dates';
import { getRealEstateSummary, type RealEstateSummary } from '@/server/services/mortgages';
import { getRealEstate } from '@/server/services/real-estate';
import { deleteValuationAction, recordValuationAction, updateValuationAction } from '../actions';
import { DeleteRealEstateButton, EditRealEstateForm } from '../real-estate-forms';
import { realEstateDateOf, realEstateHref, VALUATION_NOUN, type RealEstateParams } from '../view';
import { EquityFigures, SecuredMortgagesSection } from './secured-mortgages';
import { NavTransition } from '@/components/nav-transition';

export async function generateMetadata({ params }: RealEstatePageProps): Promise<Metadata> {
  const { id } = await params;
  return namedMetadata(async () => {
    const realEstate = await getRealEstate(await getServiceContext(), id, { date: swissToday() });
    return realEstate.name;
  });
}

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
  const query = await searchParams;
  const date = realEstateDateOf(query, today);
  const [summary, fmt] = await Promise.all([loadRealEstate(id, date), getFormatter()]);

  return (
    <NavTransition>
      <section className="flex flex-col gap-6">
        <PageHeader
          title={summary.name}
          back={<OpeningPageLink params={query} />}
          period={
            <DateControl id={summary.id} date={date} today={today} origin={openingPageOf(query)} />
          }
          secondary={
            <EditButton kind="real-estate" isInHeader label={`Edit ${summary.name}`}>
              Edit
            </EditButton>
          }
          primary={<AddButton choices={[{ kind: 'valuation', item: 'Valuation' }]} />}
        />
        <KeyFigures>
          <Value summary={summary} today={today} fmt={fmt} />
          <EquityFigures summary={summary} fmt={fmt} />
        </KeyFigures>
        <SecuredMortgagesSection summary={summary} fmt={fmt} />
        <DatedValuesSection
          noun={VALUATION_NOUN}
          values={summary.valuations}
          update={updateValuationAction}
          remove={deleteValuationAction}
          isWhole
          fmt={fmt}
        />
        <EditDrawer
          kind="real-estate"
          title="Edit Real Estate"
          deletion={<DeleteRealEstateButton realEstate={summary} />}
        >
          <EditRealEstateForm realEstate={summary} />
        </EditDrawer>
        <AddDrawer
          kind="valuation"
          title="Add Valuation"
          description={`What ${summary.name} is worth on a date, in ${BASE_CURRENCY}.`}
        >
          <RecordDatedValueForm
            noun={VALUATION_NOUN}
            asset={{ label: 'Real Estate', name: summary.name }}
            action={recordValuationAction.bind(null, summary.id)}
            hint="Zero records a sale."
          />
        </AddDrawer>
      </section>
    </NavTransition>
  );
}

interface DateControlProps {
  id: string;
  date: string;
  today: string;
  /** The page whose figure opened this one, which every date keeps the way back to. */
  origin: DrillOrigin | null;
}

/** The `?date=` picker, a plain GET form; Today drops the date from the URL. */
function DateControl({ id, date, today, origin }: DateControlProps) {
  return (
    <form
      method="get"
      action={realEstatePath(id)}
      aria-label="Value date"
      className="flex flex-wrap items-center gap-2 text-sm"
    >
      <OpeningPageFields origin={origin} />
      <label htmlFor="value-date" className="text-muted">
        Value on
      </label>
      <DateField id="value-date" label="Value date" name="date" value={date} required />
      <Button type="submit" variant="secondary">
        Show value
      </Button>
      {date !== today && (
        <Link
          href={withOrigin(realEstateHref(id, today, today), origin)}
          className={LINK_BUTTON_CLASS}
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
    <KeyFigure
      id="value"
      label={
        <span className="flex items-center gap-2">
          {label}
          {summary.isSold && <span className={BADGE_CLASS.neutral}>Sold</span>}
        </span>
      }
      note={note}
    >
      {wholeChf(summary.valueMinor, fmt)}
    </KeyFigure>
  );
}
