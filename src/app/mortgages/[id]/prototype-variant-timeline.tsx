/**
 * PROTOTYPE, throwaway. Variant C, "Timeline": the Mortgage read by time, since its decisions
 * are Maturity dates. A ruled row of four key figures (the next maturity among them), then each
 * Tranche as a bar from its start to its Maturity date across one shared axis with today marked,
 * then the Period and the Pledged 3a side by side. The forms fold away at the foot.
 */

import Link from 'next/link';
import { FigureLink } from '@/app/analytics/card/figure-link';
import {
  BADGE_CLASS,
  GROUP_LABEL_CLASS,
  KEY_FIGURE_AMOUNT_CLASS,
  SECTION_TITLE_CLASS,
  SMALL_BUTTON_CLASS,
} from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import { presetLabel } from '@/lib/analytics/period';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import type { TrancheSummary } from '@/server/services/mortgages';
import {
  AddTrancheForm,
  EditTrancheTermsForm,
  PledgeForm,
  RenameMortgageForm,
  UnpledgeButton,
} from '../mortgage-forms';
import { timeLeftLabel } from '../view';
import { dayOf, drillHref, ProtoHeader, type PrototypeData } from './prototype-shared';
import { ContractRate, Rate } from './table-cells';

/** How far past the last Maturity date the axis runs when a Tranche has none (SARON). */
const OPEN_END_DAYS = 365 * 2;

export function VariantTimeline({ data }: { data: PrototypeData }) {
  return (
    <section className="flex flex-col gap-8">
      <ProtoHeader data={data} />
      <KeyFigures data={data} />
      <Timeline data={data} />
      <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-2">
        <PeriodColumn data={data} />
        <PledgedColumn data={data} />
      </div>
      <ManageFold data={data} />
    </section>
  );
}

const nextMaturity = (tranches: readonly TrancheSummary[], date: string) =>
  tranches
    .filter((tranche) => !tranche.isClosed && tranche.maturityDate && tranche.maturityDate > date)
    .sort((a, b) => (a.maturityDate ?? '').localeCompare(b.maturityDate ?? ''))[0];

function Figure({
  label,
  children,
  note,
}: {
  label: string;
  children: React.ReactNode;
  note?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex min-w-0 flex-col gap-1 lg:px-5 lg:first:pl-0"
    >
      <span className={GROUP_LABEL_CLASS}>{label}</span>
      <span className={KEY_FIGURE_AMOUNT_CLASS}>{children}</span>
      {note && <span className="truncate text-xs text-muted">{note}</span>}
    </div>
  );
}

function KeyFigures({ data }: { data: PrototypeData }) {
  const { summary, period, fmt } = data;
  const next = nextMaturity(summary.tranches, summary.date);
  const chf = (minor: number | null) =>
    minor === null ? (
      <span className="text-muted">—</span>
    ) : (
      fmt.amount(minor, { currency: BASE_CURRENCY })
    );
  return (
    <div className="grid grid-cols-2 gap-y-4 divide-rule border-y border-rule py-4 lg:grid-cols-4 lg:divide-x">
      <Figure
        label="Outstanding balance"
        note={`${summary.tranches.filter((t) => !t.isClosed).length} open Tranches`}
      >
        <FigureLink href="#timeline">{chf(summary.outstandingBalanceMinor)}</FigureLink>
      </Figure>
      <Figure label="Net debt" note="Less the Pledged 3a">
        <FigureLink href="#pledged">{chf(summary.netDebtMinor)}</FigureLink>
      </Figure>
      <Figure label="Effective rate" note={presetLabel(period.preset, period.to)}>
        <Rate basisPoints={period.effectiveRateBasisPoints} fmt={fmt} />
      </Figure>
      <Figure
        label="Next maturity"
        note={
          next
            ? `${next.name} · ${fmt.amount(next.balanceMinor, { currency: next.currency })}`
            : undefined
        }
      >
        {next ? timeLeftLabel(next, summary.date) : <span className="text-muted">—</span>}
      </Figure>
    </div>
  );
}

interface Axis {
  start: number;
  end: number;
}

const pct = (axis: Axis, day: number) =>
  `${(((day - axis.start) / (axis.end - axis.start)) * 100).toFixed(2)}%`;

function axisOf(tranches: readonly TrancheSummary[], date: string): Axis {
  const today = dayOf(date);
  const starts = tranches.map((tranche) => dayOf(tranche.startDate));
  const ends = tranches.map((tranche) =>
    tranche.maturityDate ? dayOf(tranche.maturityDate) : today + OPEN_END_DAYS,
  );
  const start = Math.min(today, ...starts);
  const end = Math.max(today + 365, ...ends);
  const pad = (end - start) * 0.02;
  return { start: start - pad, end: end + pad };
}

function yearTicks(axis: Axis): number[] {
  const first = new Date((axis.start + 1) * 86_400_000).getUTCFullYear() + 1;
  const last = new Date(axis.end * 86_400_000).getUTCFullYear();
  const span = last - first;
  const every = span > 20 ? 5 : span > 8 ? 2 : 1;
  const years: number[] = [];
  for (let year = first; year <= last; year += 1)
    if ((year - first) % every === 0) years.push(year);
  return years;
}

function Timeline({ data }: { data: PrototypeData }) {
  const { summary } = data;
  if (summary.tranches.length === 0) {
    return <p className="text-sm text-muted">No Tranche yet. Add one under Manage.</p>;
  }
  const axis = axisOf(summary.tranches, summary.date);
  const today = pct(axis, dayOf(summary.date));
  return (
    <section aria-labelledby="timeline" className="flex flex-col gap-3">
      <h2 id="timeline" className={SECTION_TITLE_CLASS}>
        Tranches
      </h2>
      <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-[minmax(10rem,16rem)_minmax(0,1fr)]">
        <div className="hidden sm:block" />
        <div className="relative hidden h-5 text-xs text-muted tabular-nums sm:block">
          {yearTicks(axis).map((year) => (
            <span
              key={year}
              className="absolute -translate-x-1/2"
              style={{ left: pct(axis, dayOf(`${year}-01-01`)) }}
            >
              {year}
            </span>
          ))}
        </div>
        {summary.tranches.map((tranche) => (
          <TimelineRow key={tranche.id} tranche={tranche} axis={axis} today={today} data={data} />
        ))}
        {summary.notInTranche.map((rest) => (
          <div
            key={rest.accountId}
            className="border-t sm:col-span-2 border-rule py-2 text-sm text-warning"
          >
            Not in any Tranche: {data.fmt.amount(rest.balanceMinor, { currency: rest.currency })} in{' '}
            {rest.accountName}. Name the Tranche each repayment is for.
          </div>
        ))}
      </div>
    </section>
  );
}

interface TimelineRowProps {
  tranche: TrancheSummary;
  axis: Axis;
  today: string;
  data: PrototypeData;
}

function TimelineRow({ tranche, axis, today, data }: TimelineRowProps) {
  const { fmt, summary } = data;
  const start = dayOf(tranche.startDate);
  const end = tranche.maturityDate ? dayOf(tranche.maturityDate) : axis.end;
  const now = Math.min(Math.max(dayOf(summary.date), start), end);
  const left = pct(axis, start);
  const width = `${(((end - start) / (axis.end - axis.start)) * 100).toFixed(2)}%`;
  const elapsed = `${(((now - start) / Math.max(end - start, 1)) * 100).toFixed(2)}%`;
  return (
    <>
      <div className={`border-t border-rule py-3 ${tranche.isClosed ? 'text-muted' : ''}`}>
        <span className="flex items-center gap-1.5">
          <Link
            href={accountHref(tranche.accountId)}
            className="text-sm font-medium hover:underline"
          >
            {tranche.name}
          </Link>
          {tranche.isClosed && <span className={BADGE_CLASS.neutral}>Closed</span>}
        </span>
        <span className="block text-sm tabular-nums">
          <FigureLink href={accountHref(tranche.accountId)}>
            {fmt.amount(tranche.balanceMinor, { currency: tranche.currency })}
          </FigureLink>
        </span>
        <span className="block text-xs text-muted">
          {tranche.bankName} · <ContractRate tranche={tranche} fmt={fmt} />
        </span>
      </div>
      <div className="relative h-12 sm:h-auto sm:border-t sm:border-rule">
        <div aria-hidden className="absolute inset-y-0 w-px bg-accent" style={{ left: today }} />
        <div
          className={`absolute top-1/2 h-3 -translate-y-1/2 overflow-hidden rounded-sm border border-rule-strong ${
            tranche.maturityDate ? '' : 'border-r-0 border-dashed'
          } ${tranche.isClosed ? 'opacity-40' : ''}`}
          style={{ left, width }}
        >
          <div className="h-full bg-ink-soft" style={{ width: elapsed }} />
        </div>
        <span
          className="absolute top-[calc(50%+0.6rem)] text-xs whitespace-nowrap text-muted tabular-nums"
          style={{ left: `calc(${left} + ${width})`, transform: 'translateX(-100%)' }}
        >
          {tranche.maturityDate
            ? `${fmt.date(tranche.maturityDate)} · ${timeLeftLabel(tranche, summary.date)}`
            : 'No Maturity date'}
        </span>
      </div>
    </>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-rule py-2 text-sm">
      <span>{label}</span>
      <span className="tabular-nums">{children}</span>
    </div>
  );
}

function PeriodColumn({ data }: { data: PrototypeData }) {
  const { period, fmt } = data;
  const chf = (minor: number | null) =>
    minor === null ? (
      <span className="text-muted">—</span>
    ) : (
      fmt.amount(minor, { currency: BASE_CURRENCY })
    );
  return (
    <section aria-labelledby="over-period" className="flex flex-col">
      <div className="flex items-baseline justify-between gap-3 pb-2">
        <h2 id="over-period" className={SECTION_TITLE_CLASS}>
          {presetLabel(period.preset, period.to)}
        </h2>
        <span className="text-xs text-muted tabular-nums">
          {fmt.date(period.from)} – {fmt.date(period.to)}
        </span>
      </div>
      <Line label="Mortgage interest">
        <FigureLink href={drillHref(data, { figure: 'mortgageInterest' })}>
          {chf(period.mortgageInterest.chfAmountMinor)}
        </FigureLink>
      </Line>
      <Line label="Principal repayments">
        <FigureLink href={drillHref(data, { figure: 'principalRepayments' })}>
          {chf(period.principalRepayments.chfAmountMinor)}
        </FigureLink>
      </Line>
      <Line label="Indirect amortisation">
        <FigureLink href={drillHref(data, { figure: 'indirectAmortisation' })}>
          {chf(period.indirectAmortisation.chfAmountMinor)}
        </FigureLink>
      </Line>
      {period.tranches.map((tranche) => (
        <Line key={tranche.id} label={`${tranche.name}, effective rate`}>
          <span className="text-muted">
            <Rate basisPoints={tranche.effectiveRateBasisPoints} fmt={fmt} />
          </span>
        </Line>
      ))}
    </section>
  );
}

function PledgedColumn({ data }: { data: PrototypeData }) {
  const { summary, fmt } = data;
  return (
    <section aria-labelledby="pledged" className="flex flex-col">
      <h2 id="pledged" className={`${SECTION_TITLE_CLASS} pb-2`}>
        Pledged 3a
      </h2>
      {summary.pledged.length === 0 && (
        <p className="border-t border-rule py-2 text-sm text-muted">
          No 3a pledged to this Mortgage.
        </p>
      )}
      {summary.pledged.map((account) => (
        <div
          key={account.accountId}
          className="flex items-baseline justify-between gap-4 border-t border-rule py-2 text-sm"
        >
          <span>
            <Link href={accountHref(account.accountId)} className="font-medium hover:underline">
              {account.accountName}
            </Link>
            <span className="block text-xs text-muted">{account.bankName}</span>
          </span>
          <span className="flex items-baseline gap-3">
            <FigureLink href={accountHref(account.accountId)}>
              {fmt.amount(account.balanceMinor, { currency: account.currency })}
            </FigureLink>
            <UnpledgeButton mortgageId={summary.id} account={account} />
          </span>
        </div>
      ))}
    </section>
  );
}

function ManageFold({ data }: { data: PrototypeData }) {
  const { summary } = data;
  return (
    <details className="group border-t border-rule pt-4">
      <summary
        className={`${SMALL_BUTTON_CLASS} inline-block cursor-pointer list-none group-open:bg-sunken`}
      >
        Manage this Mortgage
      </summary>
      <div className="mt-5 grid max-w-5xl gap-10 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          {summary.tranches.map((tranche) => (
            <details key={tranche.id}>
              <summary className="cursor-pointer text-sm font-medium">
                Edit {tranche.name} terms
              </summary>
              <div className="mt-3">
                <EditTrancheTermsForm mortgageId={summary.id} tranche={tranche} />
              </div>
            </details>
          ))}
          <h3 className={GROUP_LABEL_CLASS}>Add a Tranche</h3>
          <AddTrancheForm
            mortgageId={summary.id}
            candidates={data.trancheCandidates}
            tranches={summary.tranches}
          />
        </div>
        <div className="flex flex-col gap-4">
          <h3 className={GROUP_LABEL_CLASS}>Pledge a 3a Account</h3>
          <PledgeForm mortgageId={summary.id} candidates={data.pledgeCandidates} />
          <h3 className={GROUP_LABEL_CLASS}>Rename</h3>
          <RenameMortgageForm mortgage={{ id: summary.id, name: summary.name }} />
        </div>
      </div>
    </details>
  );
}
