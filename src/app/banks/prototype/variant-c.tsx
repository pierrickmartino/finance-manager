'use client';

/*
 * PROTOTYPE, throwaway. C, Deck: one card per Bank, read by scrolling. Each card slides over the one
 * before, whose tab stays in sight, and the total at the top adds the Banks up as they arrive.
 */
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { RollingAmount } from '@/components/rolling-amount';
import { GROUP_LABEL_CLASS, HEADLINE_AMOUNT_CLASS } from '@/components/surface';
import { pathThrough } from '@/lib/reporting/smooth-path';
import { AccountRows, BankNotes, STILL, sum, type ProtoBank, type VariantProps } from './shared';

/** Where the first card rests, under the total; each next one a tab lower. */
const TOP = 132;
const TAB = 46;
/** How near its place a card has to be to count as arrived. */
const ARRIVED_WITHIN = 160;

const restsAt = (index: number) => TOP + index * TAB;

export function VariantC({ banks, dates }: VariantProps) {
  const fmt = useFormatter();
  const marks = useRef<(HTMLDivElement | null)[]>([]);
  const [arrived, setArrived] = useState(1);

  useEffect(() => {
    const read = () =>
      setArrived(
        Math.max(
          1,
          marks.current.filter(
            (mark, i) => mark && mark.getBoundingClientRect().top <= restsAt(i) + ARRIVED_WITHIN,
          ).length,
        ),
      );
    read();
    window.addEventListener('scroll', read, { passive: true });
    window.addEventListener('resize', read);
    return () => {
      window.removeEventListener('scroll', read);
      window.removeEventListener('resize', read);
    };
  }, []);

  const goTo = (index: number) => {
    const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollBy({
      top: marks.current[index]!.getBoundingClientRect().top - restsAt(index),
      behavior: isReduced ? 'instant' : 'smooth',
    });
  };

  const current = banks[arrived - 1]!;
  const isAll = arrived === banks.length;
  return (
    <div>
      <div className="sticky top-0 z-20 -mx-4 bg-paper px-4 pt-4 pb-3 md:-mx-6 md:px-6">
        <p className="flex flex-col">
          <span className="truncate text-sm text-muted">
            {isAll
              ? `All ${banks.length} Banks`
              : arrived === 1
                ? current.name
                : `${arrived} of ${banks.length} Banks, up to ${current.name}`}
          </span>
          <span className={HEADLINE_AMOUNT_CLASS}>
            <RollingAmount
              text={fmt.amount(sum(banks.slice(0, arrived).map((b) => b.chfMinor)), {
                currency: 'CHF',
              })}
            />
          </span>
        </p>
        <ol className="mt-3 flex gap-1.5">
          {banks.map((bank, i) => (
            <li key={bank.id} className="min-w-0 flex-1">
              <button
                type="button"
                aria-current={i === arrived - 1 ? 'true' : undefined}
                onClick={() => goTo(i)}
                className="group flex w-full flex-col gap-1.5 py-1 text-left"
              >
                <span className="relative block h-1 w-full rounded-full bg-rule">
                  <motion.span
                    className={`absolute inset-0 origin-left rounded-full ${i === arrived - 1 ? 'bg-accent' : 'bg-ramp-3'}`}
                    initial={false}
                    animate={{ scaleX: i < arrived ? 1 : 0 }}
                  />
                </span>
                <span
                  className={`truncate text-xs group-hover:text-ink ${i < arrived ? 'text-ink-soft' : 'text-muted'}`}
                >
                  {bank.name}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div>
        {banks.map((bank, i) => (
          <DeckCard
            key={bank.id}
            bank={bank}
            dates={dates}
            index={i}
            depth={Math.max(0, arrived - 1 - i)}
            onOpen={() => goTo(i)}
            markRef={(element) => {
              marks.current[i] = element;
            }}
          />
        ))}
        {/* Room for the last card to reach its place. */}
        <div style={{ height: `calc(100dvh - ${restsAt(banks.length - 1)}px - 24rem)` }} />
      </div>
    </div>
  );
}

interface DeckCardProps {
  bank: ProtoBank;
  dates: string[];
  index: number;
  /** How many cards lie over it. */
  depth: number;
  onOpen: () => void;
  markRef: (element: HTMLDivElement | null) => void;
}

function DeckCard({ bank, dates, index, depth, onOpen, markRef }: DeckCardProps) {
  const fmt = useFormatter();
  return (
    <>
      <div ref={markRef} aria-hidden />
      <motion.article
        aria-label={bank.name}
        initial={false}
        animate={{ scale: 1 - depth * 0.012 }}
        style={{ top: restsAt(index) }}
        className="sticky mb-10 min-h-96 origin-top rounded-xl border border-rule-strong bg-surface"
      >
        <button
          type="button"
          onClick={onOpen}
          className="flex w-full items-center gap-3 rounded-t-xl px-4 text-left hover:bg-sunken"
          style={{ height: TAB }}
        >
          <Logo name={bank.name} logoUrl={bank.logo} size="sm" />
          <span className="min-w-0 flex-1 truncate font-display">{bank.name}</span>
          <span className="font-medium tabular-nums">
            {fmt.amount(bank.chfMinor, { currency: 'CHF' })}
          </span>
        </button>
        <div className="grid gap-x-8 gap-y-4 border-t border-rule p-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <History bank={bank} dates={dates} />
          <div className="flex flex-col gap-3">
            <AccountRows bank={bank} />
            <BankNotes bank={bank} />
          </div>
        </div>
      </motion.article>
    </>
  );
}

/** The Bank's CHF total over a year, drawn left to right as its card comes in. */
function History({ bank, dates }: { bank: ProtoBank; dates: string[] }) {
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  const low = Math.min(...bank.history);
  const high = Math.max(...bank.history);
  if (bank.accounts.length === 0) return <p className="text-sm text-muted">Nothing held here.</p>;
  const spots = bank.history.map((value, i) => ({
    x: (i / (bank.history.length - 1)) * 100,
    y: high === low ? 50 : 92 - ((value - low) / (high - low)) * 84,
  }));
  const line = pathThrough(spots, 0, spots.length - 1, { isSmooth: true });
  const change = bank.history.at(-1)! - bank.history[0]!;
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <figcaption className="flex items-baseline justify-between gap-3 text-xs text-muted">
        <span className={GROUP_LABEL_CLASS}>Since {fmt.date(dates[0]!)}</span>
        <span className="text-ink tabular-nums">
          {change > 0 ? '+' : ''}
          {fmt.amount(change, { currency: 'CHF' })}
        </span>
      </figcaption>
      {/* Watched here, not on the drawing: a fully clipped element never counts as in view. */}
      <motion.div
        className="relative h-24 md:h-56"
        initial="hidden"
        whileInView="drawn"
        viewport={{ once: true, amount: 0.4 }}
      >
        <motion.svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
          className="absolute inset-0 h-full w-full"
          variants={{
            hidden: { clipPath: 'inset(0 100% 0 0)' },
            drawn: { clipPath: 'inset(0 0% 0 0)' },
          }}
          transition={isReduced ? STILL : { duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        >
          <path d={`${line} L100,100 L0,100 Z`} className="fill-ramp-5" fillOpacity={0.35} />
          <path
            d={line}
            fill="none"
            strokeWidth={1.75}
            vectorEffect="non-scaling-stroke"
            className="stroke-ramp-1"
          />
        </motion.svg>
      </motion.div>
      <p className="flex justify-between gap-3 text-xs text-muted tabular-nums">
        <span>Lowest {fmt.amount(low, { isWhole: true })}</span>
        <span>Highest {fmt.amount(high, { isWhole: true })}</span>
      </p>
    </figure>
  );
}
