'use client';

import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import { gradientFill, RampGradient, useRampGradientIds } from '@/components/ramp-gradient';
import { cssGradient, PLOT_LABEL, RAMP_FILLS, type RampFill } from '@/lib/color/ramp-fills';
import type { LineMarker, NetWorthBand, PeriodValue } from '@/lib/reporting/card';
import {
  alongLine,
  bandPath,
  bandUnder,
  stackBands,
  type Span,
} from '@/lib/reporting/net-worth-chart';
import { labelSide, scaleOf, type LabelSide, type Scale } from '@/lib/reporting/plot-scale';
import { netWorthPlate, type NetWorthPlate } from '@/lib/reporting/net-worth-plate';
import type { AccountKind } from '@/server/services/accounts/input';
import { CHART_TOOLTIP_CLASS, tooltipSideClass } from './chart-tooltip';
import { PlotControl } from './plot-control';
import { PLOT_FIGURES_ATTRIBUTE, usePlotPointer } from './use-plot-pointer';

/**
 * The Net worth card's mark (docs/design-system.md, "Charts"): a band per account kind,
 * current, savings and 3a stacked above zero and loans below, under the near-white Net worth
 * line and the area under it. The bands above zero and the area are ramp gradients (fills
 * only); the line, its points and its label stay flat. Capital movements sit on the line as
 * diamonds in the cyan accent, the point of the chart. Amounts in minor units, shown in CHF.
 */

type Money = (minor: number) => string;

/**
 * A band's fill, its dot at the picked point and its legend swatch: a ramp gradient filling
 * both band and swatch, or, for debt, flat classes.
 */
type BandTone = { dot: string } & ({ gradient: RampFill } | { fill: string; swatch: string });

/** Each kind's tone; a loan, below zero, is debt, so `negative` and never the ramp. */
const BAND_TONES: Record<AccountKind, BandTone> = {
  current: { gradient: RAMP_FILLS.currentBand, dot: 'bg-ramp-2' },
  savings: { gradient: RAMP_FILLS.savingsBand, dot: 'bg-ramp-4' },
  '3a': { gradient: RAMP_FILLS.pillarBand, dot: 'bg-ramp-5' },
  loan: { fill: 'fill-negative/45', swatch: 'bg-negative/45', dot: 'bg-negative' },
};

/** The value label's plate and text, the pair `design-tokens.test.ts` checks over the bands. */
const LABEL_TONE =
  'bg-ink text-paper' satisfies `bg-${typeof PLOT_LABEL.plate} text-${typeof PLOT_LABEL.text}`;

/** A loan is tracked by Balance snapshots: it holds flat until the next point, then steps. */
const isStepped = (band: NetWorthBand): boolean => band.key === 'loan';

interface PlotProps {
  points: PeriodValue[];
  bands: NetWorthBand[];
  stacks: Span[][];
  scale: Scale;
}

/**
 * The drawing under the links: the area under the Net worth line (seen where no band covers
 * it), the bands, the zero line and the line itself.
 */
function NetWorthPlot({ points, bands, stacks, scale }: PlotProps) {
  const idOf = useRampGradientIds();
  const line = points.map((point, i) => `${scale.x(i)},${scale.y(point.value)}`);
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      aria-hidden
    >
      <defs>
        <RampGradient id={idOf('area')} fill={RAMP_FILLS.netWorthArea} />
        {bands.map((band) => {
          const tone = BAND_TONES[band.key];
          return (
            'gradient' in tone && (
              <RampGradient key={band.key} id={idOf(band.key)} fill={tone.gradient} />
            )
          );
        })}
      </defs>
      {points.length > 1 && (
        <path
          d={`M${scale.x(0)},${scale.y(0)} L${line.join(' L')} L${scale.x(points.length - 1)},${scale.y(0)} Z`}
          fill={gradientFill(idOf('area'))}
        />
      )}
      {bands.map((band, b) => {
        const tone = BAND_TONES[band.key];
        return (
          <path
            key={band.key}
            d={bandPath(stacks[b]!, isStepped(band), scale)}
            {...('gradient' in tone
              ? { fill: gradientFill(idOf(band.key)) }
              : { className: tone.fill })}
          />
        );
      })}
      <line
        x1={0}
        x2={100}
        y1={scale.y(0)}
        y2={scale.y(0)}
        className="stroke-rule-strong"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      <polyline
        points={line.join(' ')}
        fill="none"
        className="stroke-ink"
        strokeWidth={2}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Where a value label hangs from its dot, so it never runs past the plot's edge. */
const LABEL_SIDE_CLASS: Record<LabelSide, string> = {
  start: 'left-0',
  center: 'left-1/2 -translate-x-1/2',
  end: 'right-0',
};

/** A dot per point on the line (hollow while running), drawn under the control. */
function PointDots({ points, scale }: Pick<PlotProps, 'points' | 'scale'>) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {points.map((point, i) => (
        <span
          key={point.label}
          className={`absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink ${
            point.isPartial ? 'bg-surface' : 'bg-ink'
          }`}
          style={{ left: `${scale.x(i)}%`, top: `${scale.y(point.value)}%` }}
        />
      ))}
    </div>
  );
}

interface LatestLabelProps {
  point: PeriodValue;
  x: number;
  y: number;
  money: Money;
}

/** The latest point's value, at rest only: a picked month's plate takes its place. */
function LatestLabel({ point, x, y, money }: LatestLabelProps) {
  return (
    <span
      data-testid="net-worth-latest"
      className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${x}%`, top: `${y}%` }}
      aria-hidden
    >
      <span
        className={`absolute -top-2 -translate-y-full ${LABEL_SIDE_CLASS[labelSide(x)]} rounded-lg px-2 py-1 text-xs whitespace-nowrap ${LABEL_TONE}`}
      >
        {money(point.value)}
      </span>
    </span>
  );
}

interface ActivePointProps {
  points: PeriodValue[];
  bands: NetWorthBand[];
  stacks: Span[][];
  index: number;
  scale: Scale;
}

/** The picked point's marks: a crosshair, and its dots on the line and bands, ringed in surface. */
function ActivePoint({ points, bands, stacks, index, scale }: ActivePointProps) {
  const x = scale.x(index);
  const point = points[index]!;
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <span
        className="absolute top-0 bottom-0 w-px -translate-x-1/2 bg-rule-strong"
        style={{ left: `${x}%` }}
      />
      {bands.map((band, b) => {
        if ((band.points[index]?.value ?? 0) === 0) return null;
        const { low, high } = stacks[b]![index]!;
        return (
          <span
            key={band.key}
            className={`absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface ${BAND_TONES[band.key].dot}`}
            style={{ left: `${x}%`, top: `${scale.y((low + high) / 2)}%` }}
          />
        );
      })}
      <span
        className={`absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink ring-2 ring-surface ${
          point.isPartial ? 'bg-surface' : 'bg-ink'
        }`}
        style={{ left: `${x}%`, top: `${scale.y(point.value)}%` }}
      />
    </div>
  );
}

interface PointPlateProps {
  plate: NetWorthPlate;
  /** Where the crosshair is, in % of the plot's width. */
  x: number;
  isTappable: boolean;
}

/**
 * The picked point's figures on a plate beside the crosshair: Net worth and each kind's
 * balance, each a link to its Accounts as of the date. They follow a mouse, so they let its
 * clicks through to the plot; a tap or the keyboard reaches their links.
 */
function PointPlate({ plate, x, isTappable }: PointPlateProps) {
  return (
    <div
      className={`${CHART_TOOLTIP_CLASS} ${tooltipSideClass(x)} ${isTappable ? '' : 'pointer-events-none'}`}
      style={{ left: `${x}%` }}
    >
      <p className="font-medium whitespace-nowrap text-ink">{plate.heading}</p>
      <dl
        {...{ [PLOT_FIGURES_ATTRIBUTE]: '' }}
        className="mt-1 grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5"
      >
        {plate.rows.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-muted">{row.label}</dt>
            <dd className="text-right text-ink tabular-nums">
              <Link
                href={row.href}
                aria-label={`${row.label}, ${plate.heading}: ${row.value}`}
                className="rounded-sm whitespace-nowrap hover:underline"
              >
                {row.value}
              </Link>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

interface CapitalMarkerLinkProps {
  marker: LineMarker;
  /** Where it sits in the plot, in percent. */
  x: number;
  y: number;
}

/**
 * A capital movement on the line: a diamond in the accent that opens its Transaction, above the
 * plot's crosshair and plate. Hovering it, or focusing it from the keyboard (not a click's
 * focus), shows its own small plate, its date and title, beside it on whichever side keeps it
 * inside the plot and above every diamond, its neighbours included. Its name says the same, so
 * the plate adds nothing a screen reader misses.
 */
function CapitalMarkerLink({ marker, x, y }: CapitalMarkerLinkProps) {
  const fmt = useFormatter();
  // Its own box (laid out as if absent), so its `peer` reaches its own plate, not later ones.
  return (
    <div className="contents">
      <Link
        href={marker.href}
        aria-label={`Capital movement on ${marker.date}: ${marker.title}`}
        className="peer group absolute z-20 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
        style={{ left: `${x}%`, top: `${y}%` }}
      >
        <span className="h-2.5 w-2.5 rotate-45 border border-paper bg-accent group-hover:scale-125 group-focus-visible:scale-125" />
      </Link>
      {/* A layer over the diamonds (z-20), so no neighbour covers the plate. */}
      <div className="pointer-events-none absolute inset-0 z-30 hidden peer-hover:block peer-focus-visible:block">
        <div
          role="tooltip"
          className={`${CHART_TOOLTIP_CLASS} ${tooltipSideClass(x)} -translate-y-1/2`}
          style={{ left: `${x}%`, top: `${y}%` }}
        >
          <p className="whitespace-nowrap text-muted">{fmt.date(marker.date)}</p>
          <p className="font-medium whitespace-nowrap text-ink">{marker.title}</p>
        </div>
      </div>
    </div>
  );
}

/** A band's legend swatch: its gradient, or its flat tone. */
function Swatch({ tone }: { tone: BandTone }) {
  return 'gradient' in tone ? (
    <span className="h-2 w-2 rounded-sm" style={{ backgroundImage: cssGradient(tone.gradient) }} />
  ) : (
    <span className={`h-2 w-2 rounded-sm ${tone.swatch}`} />
  );
}

/** The first and latest period under the plot, and a swatch per band. */
function NetWorthLegend({ points, bands }: Pick<PlotProps, 'points' | 'bands'>) {
  return (
    <>
      {points.length > 0 && (
        <div className="mt-3 flex justify-between text-xs text-muted" aria-hidden>
          <span>{points[0]!.label}</span>
          {points.length > 1 && <span>{points.at(-1)!.label}</span>}
        </div>
      )}
      {bands.length > 0 && (
        <figcaption className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted" aria-hidden>
          {bands.map((band) => (
            <span key={band.key} className="flex items-center gap-1.5">
              <Swatch tone={BAND_TONES[band.key]} />
              {band.label}
            </span>
          ))}
        </figcaption>
      )}
    </>
  );
}

interface NetWorthLineProps {
  points: PeriodValue[];
  bands: NetWorthBand[];
  markers?: LineMarker[];
}

/**
 * Net worth over time: the bands by account kind and the Net worth line over them, read as one
 * focusable plot (`usePlotPointer`). The pointer or the arrow keys pick a month-end, which
 * shows its plate: Net worth and each kind's balance, each opening its Accounts as of that
 * date. A click opens the Accounts then of the band's kind under it (all of them elsewhere),
 * and Enter or Tab moves to the plate's links. A diamond per capital movement, above the plot,
 * opens its Transaction.
 */
export function NetWorthLine({ points, bands, markers = [] }: NetWorthLineProps) {
  const fmt = useFormatter();
  const money = (minor: number) => fmt.amount(minor, { currency: 'CHF', isWhole: true });
  const stacks = stackBands(bands);
  const scale = scaleOf(points.length, [
    ...points.map((point) => point.value),
    ...stacks.flat().flatMap((span) => [span.low, span.high]),
  ]);
  // The Accounts as of the picked date: the band's kind under the click, or all of them.
  const pointer = usePlotPointer(points.length, (index, height) => {
    const spans = bands.map((band, b) => ({ key: band.key, span: stacks[b]![index]! }));
    const kind = bandUnder(height, spans, scale);
    const band = bands.find((candidate) => candidate.key === kind);
    return (band?.points[index] ?? points[index]!).href;
  });
  const { active } = pointer;
  const plate = active === null ? null : netWorthPlate(points, bands, active, money);
  const latest = points.length - 1;
  return (
    // From `lg` up the card's height is set, and the plot takes what its facts leave.
    <figure className="flex flex-col lg:flex-1">
      <div
        className="relative mx-2 mt-8 h-40 lg:h-auto lg:min-h-24 lg:flex-1"
        onBlur={pointer.onBlur}
      >
        <NetWorthPlot points={points} bands={bands} stacks={stacks} scale={scale} />
        <PointDots points={points} scale={scale} />
        {active !== null && (
          <ActivePoint points={points} bands={bands} stacks={stacks} index={active} scale={scale} />
        )}
        {points.length > 0 && active === null && (
          <LatestLabel
            point={points[latest]!}
            x={scale.x(latest)}
            y={scale.y(points[latest]!.value)}
            money={money}
          />
        )}
        {points.length > 0 && (
          <PlotControl
            pointer={pointer}
            label={`Net worth, ${points.length} points from ${points[0]!.label} to ${points[latest]!.label}. Arrow keys pick a point, Enter moves to its Accounts.`}
            announcement={plate?.sentence ?? null}
          />
        )}
        {plate && <PointPlate plate={plate} x={scale.x(active!)} isTappable={pointer.isTappable} />}
        {markers.map((marker, i) => (
          <CapitalMarkerLink
            key={`${marker.href}-${i}`}
            marker={marker}
            {...alongLine(points, marker.at, scale)}
          />
        ))}
      </div>
      <NetWorthLegend points={points} bands={bands} />
    </figure>
  );
}
