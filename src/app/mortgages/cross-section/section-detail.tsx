'use client';

import Link from 'next/link';
import { useFormatter } from '@/components/formatter-provider';
import { NAV_FORWARD } from '@/components/nav-transition';
import { SECTION_TITLE_CLASS } from '@/components/surface';
import { wholeChf } from '@/lib/real-estate/format';
import { realEstatePath } from '@/lib/real-estate/links';
import type { MortgageOverview, TrancheOverview } from '@/server/services/mortgages';
import { ContractRate } from '../[id]/table-cells';
import { mortgagePath, timeLeftLabel } from '../view';
import { layerFill } from './layer-fill';
import { owedOf, restLayerId, type Section } from './sections';

interface PointProps {
  pointedId: string | null;
  onPoint: (id: string | null) => void;
}

interface SectionDetailProps extends PointProps {
  section: Section;
  date: string;
}

/** The open section's Mortgages, each with its Tranches, in the order of the drawing's layers. */
export function SectionDetail({ section, date, pointedId, onPoint }: SectionDetailProps) {
  const { id, name, isRealEstate, mortgages, layers } = section;
  const tranches = mortgages.flatMap((mortgage) => mortgage.tranches);
  const orderOf = (trancheId: string) => tranches.findIndex((tranche) => tranche.id === trancheId);
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={SECTION_TITLE_CLASS}>{name}</h2>
        {isRealEstate && (
          <Link
            href={realEstatePath(id)}
            transitionTypes={NAV_FORWARD}
            className="text-sm text-accent-ink hover:underline"
          >
            Open Real Estate
          </Link>
        )}
      </div>
      {mortgages.length === 0 && <p className="text-sm text-muted">No Mortgage secured on it.</p>}
      {mortgages.map((mortgage) => (
        <MortgageBlock
          key={mortgage.id}
          mortgage={mortgage}
          date={date}
          orderOf={orderOf}
          pointedId={layers.some((layer) => layer.id === pointedId) ? pointedId : null}
          onPoint={onPoint}
        />
      ))}
    </>
  );
}

interface MortgageBlockProps extends PointProps {
  mortgage: MortgageOverview;
  date: string;
  /** A Tranche's place among the section's, for its fill. */
  orderOf: (trancheId: string) => number;
}

function MortgageBlock({ mortgage, date, orderOf, pointedId, onPoint }: MortgageBlockProps) {
  const { id, name, tranches, notInTrancheMinor, nextMaturity } = mortgage;
  const restId = restLayerId(id);
  return (
    <div>
      <div className="border-b border-rule pb-1.5">
        <h3 className="flex flex-wrap justify-between gap-x-4 font-medium">
          <Link
            href={mortgagePath(id)}
            transitionTypes={NAV_FORWARD}
            className="min-w-0 truncate hover:underline"
          >
            {name}
          </Link>
          <Owed minor={mortgage.outstandingBalanceMinor} />
        </h3>
        <p className="flex flex-wrap justify-between gap-x-4 text-xs text-muted">
          <span>
            {nextMaturity === null
              ? 'No Maturity date ahead'
              : `Next Maturity date in ${timeLeftLabel(nextMaturity, date).toLowerCase()}`}
          </span>
          <span>
            Net debt <Owed minor={mortgage.netDebtMinor} />
          </span>
        </p>
      </div>
      {tranches.length === 0 && <p className="py-2 text-sm text-muted">No open Tranche.</p>}
      <ul>
        {tranches.map((tranche) => (
          <LayerRow
            key={tranche.id}
            id={tranche.id}
            order={orderOf(tranche.id)}
            name={tranche.name}
            minor={tranche.chfBalanceMinor}
            pointedId={pointedId}
            onPoint={onPoint}
          >
            <TrancheTerms tranche={tranche} date={date} />
          </LayerRow>
        ))}
        {notInTrancheMinor !== 0 && (
          <LayerRow
            id={restId}
            order={null}
            name="Not in any Tranche"
            minor={notInTrancheMinor}
            pointedId={pointedId}
            onPoint={onPoint}
          />
        )}
      </ul>
    </div>
  );
}

function TrancheTerms({ tranche, date }: { tranche: TrancheOverview; date: string }) {
  const fmt = useFormatter();
  return (
    <>
      <ContractRate tranche={tranche} fmt={fmt} /> ·{' '}
      {tranche.maturityDate !== null && `${fmt.date(tranche.maturityDate)}, `}
      {timeLeftLabel(tranche, date)}
    </>
  );
}

/** Whole CHF, a debt read positive; a dash when no rate is known. */
function Owed({ minor }: { minor: number | null }) {
  const fmt = useFormatter();
  const owed = owedOf(minor);
  return <span className="tabular-nums">{owed === null ? '—' : wholeChf(owed, fmt)}</span>;
}

interface LayerRowProps extends PointProps {
  id: string;
  order: number | null;
  name: string;
  minor: number | null;
  children?: React.ReactNode;
}

/** A layer in words: pointing at the row lights its layer, and the other way round. */
function LayerRow({ id, order, name, minor, pointedId, onPoint, children }: LayerRowProps) {
  return (
    <li
      onMouseEnter={() => onPoint(id)}
      onMouseLeave={() => onPoint(null)}
      className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-md px-2 py-2 text-sm ${
        pointedId === id ? 'bg-sunken' : ''
      }`}
    >
      <span aria-hidden className={`size-3 rounded-sm ${layerFill(order)}`} />
      <span className="min-w-0">
        <span className="block truncate" title={name}>
          {name}
        </span>
        {children && <span className="block text-xs text-muted">{children}</span>}
      </span>
      <Owed minor={minor} />
    </li>
  );
}
