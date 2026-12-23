'use client';

import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from 'motion/react';
import Link from 'next/link';
import { useRef, useState, type KeyboardEvent } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { RollingAmount } from '@/components/rolling-amount';
import { CARD_CLASS, GROUP_LABEL_CLASS, HEADLINE_AMOUNT_CLASS } from '@/components/surface';
import { bySpend, matches, type ProtoMonth, type ProtoTag, type VariantProps } from './model';
import {
  CategoryBars,
  FilterInput,
  OutAndIn,
  RecentList,
  TagLinks,
  useMoney,
  useSpan,
} from './parts';

const ITEM_PX = 56;
/** How far from the focus a name goes on turning away, in names. */
const REACH = 4;

/** B: a drum of Tag names; the one in focus drives one readout, which morphs rather than swaps. */
export function VariantB({ tags, periodLabel }: VariantProps) {
  const [query, setQuery] = useState('');
  const shown = tags.filter((tag) => matches(tag, query)).sort(bySpend);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const focused = shown[Math.min(index, shown.length - 1)];

  const focus = (next: number) => {
    if (next === index) return;
    setDirection(next > index ? 1 : -1);
    setIndex(next);
  };

  return (
    <div className="grid items-start gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="flex min-w-0 flex-col gap-3 md:sticky md:top-4">
        <FilterInput
          value={query}
          onChange={(value) => {
            setQuery(value);
            setIndex(0);
          }}
        />
        {focused ? (
          // Keyed by the filter, so the drum is back at its top on a new list.
          <Reel key={query} tags={shown} index={index} onFocus={focus} />
        ) : (
          <p className="text-sm text-muted">No Tag matches “{query}”.</p>
        )}
        <p className="text-xs text-muted">Largest first. Scroll, click, or use ↑ and ↓.</p>
      </div>
      {focused && <Readout tag={focused} direction={direction} periodLabel={periodLabel} />}
    </div>
  );
}

interface ReelProps {
  tags: ProtoTag[];
  index: number;
  onFocus: (index: number) => void;
}

function Reel({ tags, index, onFocus }: ReelProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const isReduced = useReducedMotion();
  const { scrollY } = useScroll({ container: scroller });
  useMotionValueEvent(scrollY, 'change', (y) =>
    onFocus(Math.min(tags.length - 1, Math.max(0, Math.round(y / ITEM_PX)))),
  );
  const goTo = (next: number) =>
    scroller.current?.scrollTo({
      top: Math.min(tags.length - 1, Math.max(0, next)) * ITEM_PX,
      behavior: isReduced ? 'instant' : 'smooth',
    });
  const onKeyDown = (event: KeyboardEvent) => {
    const next = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: tags.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    goTo(next);
  };
  return (
    <div className="relative">
      <span
        aria-hidden
        className="absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-lg bg-accent-tint"
        style={{ height: ITEM_PX }}
      />
      <div
        ref={scroller}
        role="listbox"
        aria-label="Tags"
        aria-activedescendant={`reel-${tags[index]?.id}`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className="relative h-56 snap-y snap-mandatory [scrollbar-width:none] overflow-y-auto overscroll-contain rounded-lg [mask-image:linear-gradient(transparent,black_25%,black_75%,transparent)] md:h-[min(65vh,34rem)]"
        style={{ perspective: 900, perspectiveOrigin: '10% 50%' }}
      >
        <div style={{ height: `calc(50% - ${ITEM_PX / 2}px)` }} />
        {tags.map((tag, position) => (
          <ReelItem
            key={tag.id}
            tag={tag}
            position={position}
            scrollY={scrollY}
            isFocused={position === index}
            onPick={() => goTo(position)}
          />
        ))}
        <div style={{ height: `calc(50% - ${ITEM_PX / 2}px)` }} />
      </div>
    </div>
  );
}

interface ReelItemProps {
  tag: ProtoTag;
  position: number;
  scrollY: MotionValue<number>;
  isFocused: boolean;
  onPick: () => void;
}

/** One name, turned away and shrunk by its distance from the focus. */
function ReelItem({ tag, position, scrollY, isFocused, onPick }: ReelItemProps) {
  const distance = useTransform(scrollY, (y) =>
    Math.max(-REACH, Math.min(REACH, position - y / ITEM_PX)),
  );
  const rotateX = useTransform(distance, (d) => d * -10);
  const scale = useTransform(distance, (d) => 1 - Math.abs(d) * 0.09);
  return (
    <motion.div
      id={`reel-${tag.id}`}
      role="option"
      aria-selected={isFocused}
      onClick={onPick}
      style={{ height: ITEM_PX, rotateX, scale, originX: 0 }}
      className={`flex cursor-pointer snap-center motion-reduce:transform-none! items-center px-4 font-display text-3xl tracking-tight transition-colors ${
        isFocused ? 'text-ink' : 'text-muted hover:text-ink-soft'
      }`}
    >
      <span className="truncate">{tag.name}</span>
    </motion.div>
  );
}

interface ReadoutProps {
  tag: ProtoTag;
  direction: number;
  periodLabel: string;
}

function Readout({ tag, direction, periodLabel }: ReadoutProps) {
  const money = useMoney();
  const span = useSpan();
  return (
    <section aria-label={`Tag ${tag.name}`} className={`${CARD_CLASS} min-w-0 overflow-hidden`}>
      <div className="flex flex-col gap-1 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <span className={GROUP_LABEL_CLASS}>Total · {periodLabel}</span>
          <span className="text-xs text-muted tabular-nums">{span(tag)}</span>
        </div>
        {tag.totalMinor === null ? (
          <p className="py-2 text-sm text-muted">Nothing counted in the Period</p>
        ) : (
          <>
            <Link href={tag.totalHref} className={`${HEADLINE_AMOUNT_CLASS} hover:underline`}>
              <RollingAmount text={money(tag.totalMinor)} />
            </Link>
            <OutAndIn tag={tag} />
          </>
        )}
      </div>
      {tag.months.length > 0 && <MonthBars months={tag.months} />}
      <motion.div layout="position" className="px-5 pt-4">
        {tag.categories.length > 0 && <h3 className={GROUP_LABEL_CLASS}>Categories, net in CHF</h3>}
        <CategoryBars categories={tag.categories} />
      </motion.div>
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <motion.div
          key={tag.id}
          initial={{ opacity: 0, y: direction * 32 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          className="flex flex-col gap-2 px-5 pt-4 pb-5"
        >
          <h3 className={GROUP_LABEL_CLASS}>Recent Transactions</h3>
          <RecentList tag={tag} />
          <TagLinks tag={tag} />
        </motion.div>
      </AnimatePresence>
    </section>
  );
}

/** Keyed by place, not month: the bars of one Tag become the bars of the next. */
function MonthBars({ months }: { months: ProtoMonth[] }) {
  const fmt = useFormatter();
  const money = useMoney();
  const [pointed, setPointed] = useState<number | null>(null);
  const max = Math.max(1, ...months.map(({ netMinor }) => Math.abs(netMinor)));
  const named = pointed === null ? undefined : months[pointed];
  return (
    <div className="flex flex-col gap-2 border-y border-rule bg-paper px-5 py-3">
      <p className="text-xs text-muted tabular-nums">
        {named
          ? `${fmt.period(named.key)} · ${money(named.netMinor)}`
          : `${months.length === 1 ? 'Booked in' : `${months.length} months booked,`} ${fmt.period(months[0]!.key)}${months.length === 1 ? '' : ` to ${fmt.period(months.at(-1)!.key)}`}`}
      </p>
      <div className="flex h-20 items-end gap-0.5" onPointerLeave={() => setPointed(null)}>
        {months.map(({ key, netMinor, href }, place) => (
          <Link
            key={place}
            href={href}
            aria-label={`${fmt.period(key)}: ${money(netMinor)}`}
            onPointerEnter={() => setPointed(place)}
            onFocus={() => setPointed(place)}
            onBlur={() => setPointed(null)}
            className="flex h-full max-w-14 min-w-0 flex-1 items-end"
          >
            <motion.span
              className={`w-full rounded-t-sm ${place === pointed ? 'bg-accent' : netMinor > 0 ? 'bg-ramp-below' : 'bg-ramp-3'}`}
              initial={{ height: 0 }}
              animate={{ height: `${Math.max(3, (Math.abs(netMinor) / max) * 100)}%` }}
            />
          </Link>
        ))}
      </div>
    </div>
  );
}
