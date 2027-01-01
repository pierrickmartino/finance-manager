import Link from 'next/link';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { EditButton } from '@/components/edit-button';
import { EditDrawer } from '@/components/edit-drawer';
import {
  BADGE_CLASS,
  GROUP_LABEL_CLASS,
  SECTION_TITLE_CLASS,
  ROW_LINK_CLASS,
} from '@/components/surface';
import type { PeriodPreset } from '@/lib/analytics/period';
import { accountHref } from '@/lib/accounts/links';
import type { Formatter } from '@/lib/format';
import { owedOf } from '@/lib/mortgages/owed';
import {
  axisPercent,
  maturityLabelSide,
  timelineAxis,
  trancheSpan,
  yearTicks,
  type TimelineAxis,
} from '@/lib/mortgages/timeline';
import type { MortgageSummary, NotInTranche, TrancheSummary } from '@/server/services/mortgages';
import { DeleteTrancheButton, EditTrancheForm } from '../mortgage-forms';
import { timeLeftLabel } from '../view';
import { ContractRate } from './table-cells';

/** Both columns of every row: the Tranche, then its term on the shared axis. */
const ROW_CLASS = 'grid grid-cols-1 gap-x-4 sm:grid-cols-[minmax(10rem,16rem)_minmax(0,1fr)]';

const percent = (value: number): string => `${value.toFixed(2)}%`;

interface TrancheTimelineProps {
  summary: MortgageSummary;
  /** The page's Period, which deleting a Tranche keeps. */
  period: PeriodPreset;
  fmt: Formatter;
}

/**
 * The Tranches on the summary's date (GLOSSARY: Mortgage page), as a table: each Tranche with its
 * balance and rate, then its term as a bar on one time axis shared by all, from its start date
 * to its Maturity date, filled up to today and marked at today. Under them what of their loan
 * Accounts' balances no Tranche accounts for (ADR-0043), so the rows add up to the Outstanding
 * balance. Every bar is said in words too. Each
 * Tranche's Edit opens its terms in its own Edit drawer.
 */
export function TrancheTimeline({ summary, period, fmt }: TrancheTimelineProps) {
  return (
    <section aria-labelledby="tranches" className="flex flex-col gap-3">
      <h2 id="tranches" className={SECTION_TITLE_CLASS}>
        Tranches
      </h2>
      {summary.tranches.length === 0 ? (
        <p className="text-sm text-muted">No Tranche yet. Add one with Add Tranche.</p>
      ) : (
        <>
          <TimelineTable summary={summary} period={period} fmt={fmt} />
          {/* A phone has no axis to name the line on. */}
          <p className="text-xs text-muted sm:hidden">The vertical line marks today.</p>
        </>
      )}
      {summary.tranches.map((tranche) => (
        <EditDrawer
          key={tranche.id}
          kind="tranche"
          itemId={tranche.id}
          title="Edit Tranche"
          description={tranche.name}
          deletion={
            <DeleteTrancheButton mortgageId={summary.id} period={period} tranche={tranche} />
          }
        >
          <EditTrancheForm mortgageId={summary.id} tranche={tranche} />
        </EditDrawer>
      ))}
    </section>
  );
}

function TimelineTable({ summary, fmt }: TrancheTimelineProps) {
  const axis = timelineAxis(summary.tranches, summary.date);
  const today = percent(axisPercent(axis, summary.date));
  return (
    <div role="table" aria-label="Tranches" className="flex flex-col">
      <div role="rowgroup">
        <div role="row" className={ROW_CLASS}>
          <span role="columnheader" className={`${GROUP_LABEL_CLASS} sr-only sm:not-sr-only`}>
            Tranche
          </span>
          <span role="columnheader" className="relative hidden h-5 sm:block">
            <span className="sr-only">Term</span>
            <YearTicks axis={axis} date={summary.date} />
          </span>
        </div>
      </div>
      <div role="rowgroup">
        {summary.tranches.map((tranche) => (
          <TrancheRow
            key={tranche.id}
            tranche={tranche}
            axis={axis}
            today={today}
            date={summary.date}
            fmt={fmt}
          />
        ))}
        {summary.notInTranche.map((rest) => (
          <NotInTrancheRow key={rest.accountId} rest={rest} fmt={fmt} />
        ))}
      </div>
    </div>
  );
}

/** How near today's label a year's would touch it, in percent of the axis. */
const TICK_CLEARANCE = 6;

/** The axis's years, and today over the line that marks it: a year too near today gives way. */
function YearTicks({ axis, date }: { axis: TimelineAxis; date: string }) {
  const today = axisPercent(axis, date);
  const years = yearTicks(axis).filter(
    (year) => Math.abs(axisPercent(axis, `${year}-01-01`) - today) >= TICK_CLEARANCE,
  );
  return (
    <span aria-hidden className="text-xs text-muted tabular-nums">
      <span className="absolute -translate-x-1/2 text-ink" style={{ left: percent(today) }}>
        Today
      </span>
      {years.map((year) => (
        <span
          key={year}
          className="absolute -translate-x-1/2"
          style={{ left: percent(axisPercent(axis, `${year}-01-01`)) }}
        >
          {year}
        </span>
      ))}
    </span>
  );
}

interface TrancheRowProps {
  tranche: TrancheSummary;
  axis: TimelineAxis;
  /** Today's place on the axis. */
  today: string;
  date: string;
  fmt: Formatter;
}

/**
 * A Tranche today, what it owes reading positive; a closed one (repaid, or Refinanced) stays listed
 * with its past terms, muted.
 */
function TrancheRow({ tranche, axis, today, date, fmt }: TrancheRowProps) {
  return (
    <div
      role="row"
      className={`${ROW_CLASS} border-t border-rule ${tranche.isClosed ? 'text-muted' : ''}`}
    >
      <div role="cell" className="flex flex-col py-3">
        <span className="flex items-start gap-2">
          <Link
            href={accountHref(tranche.accountId)}
            className={`touch-target text-sm font-medium ${ROW_LINK_CLASS}`}
          >
            {tranche.name}
          </Link>
          {tranche.isClosed && <span className={BADGE_CLASS.neutral}>Closed</span>}
          <span className="-my-1 ml-auto flex">
            <EditButton kind="tranche" itemId={tranche.id} label={`Edit ${tranche.name}`}>
              Edit
            </EditButton>
          </span>
        </span>
        <span className="text-sm tabular-nums">
          <FigureLink href={accountHref(tranche.accountId)}>
            {fmt.amount(owedOf(tranche.balanceMinor), { currency: tranche.currency })}
          </FigureLink>
        </span>
        <span className="text-xs text-muted">
          {tranche.bankName} · {tranche.rateType === 'fixed' && 'Fixed '}
          <ContractRate tranche={tranche} fmt={fmt} />
        </span>
      </div>
      <div role="cell" className="relative h-12 sm:h-auto">
        <TermBar tranche={tranche} axis={axis} today={today} date={date} fmt={fmt} />
      </div>
    </div>
  );
}

/** A Tranche's term on the axis: the bar (decorative) and its dates in words at its end. */
function TermBar({ tranche, axis, today, date, fmt }: TrancheRowProps) {
  const span = trancheSpan(axis, tranche, date);
  const end = percent(span.leftPercent + span.widthPercent);
  // Before the bar's end when it ends past the middle, after it otherwise: never off the axis.
  const labelSide =
    maturityLabelSide(span) === 'before' ? '-translate-x-full pl-1' : 'translate-x-1 pr-1';
  const frame = span.isOpenEnded ? 'rounded-l-sm border-r-0 border-dashed' : 'rounded-sm';
  return (
    <>
      <span aria-hidden className="absolute inset-y-0 w-px bg-accent" style={{ left: today }} />
      <span
        aria-hidden
        className={`absolute top-1/2 h-3 -translate-y-1/2 overflow-hidden border border-rule-strong ${frame} ${
          tranche.isClosed ? 'opacity-40' : ''
        }`}
        style={{ left: percent(span.leftPercent), width: percent(span.widthPercent) }}
      >
        <span
          className="block h-full bg-ink-soft"
          style={{ width: percent(span.elapsedPercent) }}
        />
      </span>
      <span
        className={`absolute top-[calc(50%+0.6rem)] ${labelSide} bg-paper text-xs whitespace-nowrap text-muted tabular-nums`}
        style={{ left: end }}
      >
        <span className="sr-only">From {fmt.date(tranche.startDate)} to </span>
        {tranche.maturityDate
          ? `${fmt.date(tranche.maturityDate)} · ${timeLeftLabel(tranche, date)}`
          : 'No Maturity date'}
      </span>
    </>
  );
}

/** What a loan Account owes, or is owed, beyond its Tranches: linking to the Account. */
function NotInTrancheRow({ rest, fmt }: { rest: NotInTranche; fmt: Formatter }) {
  return (
    <div role="row" className="border-t border-rule py-3">
      <div role="cell" className="flex flex-col">
        <span className="text-sm font-medium">Not in any Tranche</span>
        <span className="text-sm tabular-nums">
          <FigureLink href={accountHref(rest.accountId)}>
            {fmt.amount(owedOf(rest.balanceMinor), { currency: rest.currency })}
          </FigureLink>
        </span>
        <span className="text-xs text-muted">
          {rest.accountName} · {rest.bankName}.{' '}
          <span className="text-warning">
            Name the Tranche each repayment is for, or check the amounts borrowed.
          </span>
        </span>
      </div>
    </div>
  );
}
