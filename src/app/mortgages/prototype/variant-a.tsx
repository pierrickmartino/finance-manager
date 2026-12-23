'use client';

// PROTOTYPE, throwaway: see data.ts.
import Link from 'next/link';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { RollingAmount } from '@/components/rolling-amount';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import { loanToValueTone } from '@/lib/mortgages/loan-to-value';
import { wholeChf } from '@/lib/real-estate/format';
import { realEstatePath } from '@/lib/real-estate/links';
import { LOAN_TO_VALUE_TONE_CLASS } from '../mortgages-ledger';
import { mortgagePath, timeLeftLabel } from '../view';
import { LTV_MARKS, propertiesOf, rateLabel, SPRING, STILL } from './data';
import type { ProtoData, ProtoProperty } from './data';

const LAYER_CLASS = ['bg-ramp-5', 'bg-ramp-4', 'bg-ramp-3', 'bg-ramp-2'];
const layerClass = (index: number) => LAYER_CLASS[index % LAYER_CLASS.length]!;

/** Each Real Estate as a section drawn to one scale: debt from the ground up, Equity above it. */
export function VariantA({ data }: { data: ProtoData }) {
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  const [openId, setOpenId] = useState<string | null>(null);
  const [pointedId, setPointedId] = useState<string | null>(null);
  const properties = propertiesOf(data);
  const open = properties.find((property) => property.id === openId);
  const shown = open ? [open] : properties;
  const total = (key: 'valueMinor' | 'owedMinor' | 'netDebtMinor') =>
    shown.reduce((amount, property) => amount + property[key], 0);
  const value = total('valueMinor');
  const secured = shown
    .filter((property) => property.isRealEstate)
    .reduce((amount, property) => amount + property.owedMinor, 0);
  const share = value > 0 ? secured / value : null;
  const tallest = Math.max(1, ...properties.map((p) => Math.max(p.valueMinor, p.owedMinor)));

  return (
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <div className="flex flex-col gap-8">
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
          <div>
            <p className="text-sm text-muted">Equity · {open ? open.name : 'every Real Estate'}</p>
            <p className="font-display text-4xl sm:text-6xl">
              <RollingAmount text={wholeChf(value - secured, fmt)} />
            </p>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            {[
              { label: 'Value', text: wholeChf(value, fmt), tone: '' },
              { label: 'Outstanding balance', text: wholeChf(total('owedMinor'), fmt), tone: '' },
              { label: 'Net debt', text: wholeChf(total('netDebtMinor'), fmt), tone: '' },
              {
                label: 'Loan-to-value',
                text: share === null ? '—' : fmt.percent(share),
                tone: LOAN_TO_VALUE_TONE_CLASS[loanToValueTone(share)],
              },
            ].map(({ label, text, tone }) => (
              <div key={label}>
                <dt className={GROUP_LABEL_CLASS}>{label}</dt>
                <dd className={`font-display text-xl ${tone}`}>
                  <RollingAmount text={text} />
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex h-[32rem] items-stretch gap-2 border-b border-rule-strong sm:gap-4">
          {properties.map((property) => (
            <Section
              key={property.id}
              property={property}
              date={data.overview.date}
              scale={Math.max(property.valueMinor, property.owedMinor) / tallest}
              state={!open ? 'idle' : property === open ? 'open' : 'aside'}
              pointedId={pointedId}
              onPoint={setPointedId}
              onToggle={() => setOpenId(property.id === openId ? null : property.id)}
            />
          ))}
        </div>
        <p className="-mt-5 text-xs text-muted">
          Heights share one scale. Debt is stacked from the ground, a layer per Tranche; what is
          above it is Equity. Press a Real Estate to open it.
        </p>
      </div>
    </MotionConfig>
  );
}

interface SectionProps {
  property: ProtoProperty;
  date: string;
  /** Its height as a share of the tallest. */
  scale: number;
  state: 'idle' | 'open' | 'aside';
  pointedId: string | null;
  onPoint: (id: string | null) => void;
  onToggle: () => void;
}

function Section({ property, date, scale, state, pointedId, onPoint, onToggle }: SectionProps) {
  const fmt = useFormatter();
  const { name, valueMinor, owedMinor, tranches } = property;
  const extent = Math.max(valueMinor, owedMinor, 1);
  const inTranches = tranches.reduce((total, tranche) => total + tranche.owedMinor, 0);
  const rest = Math.max(0, owedMinor - inTranches);
  const isOpen = state === 'open';
  const ltv = valueMinor > 0 ? owedMinor / valueMinor : null;

  return (
    <motion.div
      initial={false}
      animate={{ flexGrow: isOpen ? 7 : 1, opacity: state === 'aside' ? 0.55 : 1 }}
      style={{ flexBasis: 0 }}
      className={`min-w-12 gap-4 ${state === 'aside' ? 'hidden sm:flex' : 'flex'}`}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="group flex min-w-12 flex-1 flex-col justify-end text-left"
      >
        <span className="flex h-16 flex-col justify-end pb-2">
          <span className={`truncate text-sm font-medium ${isOpen ? 'hidden' : ''}`}>{name}</span>
          <span
            className={`text-sm tabular-nums ${LOAN_TO_VALUE_TONE_CLASS[loanToValueTone(ltv)]}`}
          >
            {ltv === null ? '—' : fmt.percent(ltv)}
          </span>
        </span>
        <span
          className="relative flex w-full flex-col overflow-hidden rounded-t-md border border-b-0 border-rule-strong bg-surface transition-colors group-hover:border-accent"
          style={{ height: `calc((100% - 4rem) * ${scale})` }}
        >
          <span style={{ flexGrow: extent - owedMinor, flexBasis: 0 }} />
          {rest > 0 && <span className="bg-sunken" style={{ flexGrow: rest, flexBasis: 0 }} />}
          {tranches.map((tranche, index) => (
            <span
              key={tranche.id}
              onMouseEnter={() => onPoint(tranche.id)}
              onMouseLeave={() => onPoint(null)}
              className={`border-t border-paper transition-opacity ${layerClass(index)} ${
                pointedId !== null && pointedId !== tranche.id && isOpen ? 'opacity-35' : ''
              }`}
              style={{ flexGrow: tranche.owedMinor, flexBasis: 0 }}
            />
          ))}
          {valueMinor > 0 &&
            LTV_MARKS.map((mark) => (
              <span
                key={mark.label}
                className="absolute inset-x-0 border-t border-dashed border-ink/50"
                style={{ bottom: `${((mark.share * valueMinor) / extent) * 100}%` }}
              >
                <span className="absolute right-1 bottom-0 text-xs text-ink">{mark.label}</span>
              </span>
            ))}
        </span>
      </button>
      <AnimatePresence initial={false} mode="popLayout">
        {isOpen && (
          <motion.div
            key="detail"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            className="flex min-w-0 flex-[5] flex-col sm:flex-[3] gap-5 overflow-y-auto py-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-2xl">{name}</h2>
              {property.isRealEstate && (
                <Link
                  href={realEstatePath(property.id)}
                  className="text-sm text-accent-ink hover:underline"
                >
                  Open Real Estate →
                </Link>
              )}
            </div>
            {property.mortgages.length === 0 && (
              <p className="text-sm text-muted">No Mortgage is secured on it.</p>
            )}
            {property.mortgages.map((mortgage) => (
              <section key={mortgage.id}>
                <h3 className="flex flex-wrap justify-between gap-x-4 border-b border-rule pb-1.5 font-medium">
                  <Link href={mortgagePath(mortgage.id)} className="hover:underline">
                    {mortgage.name}
                  </Link>
                  <span className="tabular-nums">
                    {wholeChf(0 - (mortgage.outstandingBalanceMinor ?? 0), fmt)}
                  </span>
                </h3>
                <ul>
                  {tranches.map((tranche, index) =>
                    tranche.mortgageId !== mortgage.id ? null : (
                      <li
                        key={tranche.id}
                        onMouseEnter={() => onPoint(tranche.id)}
                        onMouseLeave={() => onPoint(null)}
                        className={`grid grid-cols-[auto_1fr_auto] items-center gap-x-3 rounded-md px-2 py-2 text-sm ${
                          pointedId === tranche.id ? 'bg-sunken' : ''
                        }`}
                      >
                        <span className={`size-3 rounded-sm ${layerClass(index)}`} />
                        <span className="min-w-0">
                          <span className="block truncate">{tranche.name}</span>
                          <span className="text-xs text-muted">
                            {rateLabel(tranche)} · {timeLeftLabel(tranche, date)}
                          </span>
                        </span>
                        <span className="tabular-nums">{wholeChf(tranche.owedMinor, fmt)}</span>
                      </li>
                    ),
                  )}
                </ul>
              </section>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
