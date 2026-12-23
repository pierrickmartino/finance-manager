'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useState, type PointerEvent } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { RollingAmount } from '@/components/rolling-amount';
import { CARD_CLASS, GROUP_LABEL_CLASS } from '@/components/surface';
import { monthIndex, monthStart } from '@/lib/dates';
import { bySpend, matches, type ProtoTag, type VariantProps } from './model';
import {
  CategoryBars,
  FilterInput,
  NothingCounted,
  OutAndIn,
  RecentList,
  Segments,
  TagLinks,
  useMoney,
  useSpan,
} from './parts';

const ORDERS = [
  { key: 'recent', label: 'Latest' },
  { key: 'spend', label: 'Largest' },
  { key: 'name', label: 'A–Z' },
] as const;
type Order = (typeof ORDERS)[number]['key'];

const lastKey = (tag: ProtoTag) => tag.months.at(-1)!.key;
const COMPARE: Record<Order, (a: ProtoTag, b: ProtoTag) => number> = {
  recent: (a, b) => lastKey(b).localeCompare(lastKey(a)),
  spend: bySpend,
  name: (a, b) => a.name.localeCompare(b.name),
};

/** Names, track, amounts. The track takes the whole second row on a phone. */
const LANE_GRID =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 sm:grid-cols-[11rem_minmax(0,1fr)_9rem]';
const TRACK_CELL = 'col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1';

const indexOf = (key: string) => monthIndex(`${key}-01`);
const keyOf = (index: number) => monthStart(index).slice(0, 7);

/** A: every Tag a lane on one time axis. Scrub to read one month across them; a lane unfolds. */
export function VariantA({ tags, periodLabel }: VariantProps) {
  const fmt = useFormatter();
  const money = useMoney();
  const [order, setOrder] = useState<Order>('recent');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [scrub, setScrub] = useState<number | null>(null);

  const counted = tags.filter((tag) => tag.months.length > 0);
  const lanes = counted.filter((tag) => matches(tag, query)).sort(COMPARE[order]);
  if (counted.length === 0) return <NothingCounted tags={tags} />;

  const first = Math.min(...counted.map((tag) => indexOf(tag.months[0]!.key)));
  const last = Math.max(...counted.map((tag) => indexOf(lastKey(tag))));
  const span = last - first + 1;
  const percent = (index: number) => ((index - first) / span) * 100;
  const scrubKey = scrub === null ? null : keyOf(scrub);
  const years = Array.from({ length: span }, (_, i) => first + i).filter((i) => i % 12 === 0);

  const onScrub = (event: PointerEvent<HTMLElement>) => {
    const track = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - track.left) / track.width;
    setScrub(first + Math.min(span - 1, Math.max(0, Math.floor(share * span))));
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterInput value={query} onChange={setQuery} />
        <Segments label="Order Tags" options={ORDERS} value={order} onChange={setOrder} />
      </div>

      <div className={`${CARD_CLASS} relative`} onPointerLeave={() => setScrub(null)}>
        <div className={`${LANE_GRID} border-b border-rule px-4 py-2 ${GROUP_LABEL_CLASS}`}>
          <span>Tag</span>
          <div className={`${TRACK_CELL} relative h-5`}>
            {years.map((index) => (
              <span
                key={index}
                className={`absolute top-0.5 border-l border-rule-strong pl-1 tabular-nums transition-opacity ${scrub === null ? '' : 'opacity-40'}`}
                style={{ left: `${percent(index)}%` }}
              >
                {keyOf(index).slice(0, 4)}
              </span>
            ))}
            {scrub !== null && (
              <motion.span
                className="absolute top-0 z-10 rounded-md bg-ink px-1.5 py-0.5 whitespace-nowrap text-on-ink tabular-nums"
                initial={false}
                animate={{ left: `${percent(scrub + 0.5)}%` }}
                style={{ x: '-50%' }}
              >
                {fmt.period(keyOf(scrub))}
              </motion.span>
            )}
          </div>
          <span className="text-right">{scrubKey ? fmt.period(scrubKey) : periodLabel}</span>
        </div>

        <ul aria-label="Tags over time">
          <AnimatePresence initial={false}>
            {lanes.map((tag, index) => {
              const month = tag.months.find(({ key }) => key === scrubKey);
              const isDimmed = scrubKey !== null && !month;
              const from = indexOf(tag.months[0]!.key);
              const to = indexOf(lastKey(tag));
              const max = Math.max(1, ...tag.months.map(({ netMinor }) => Math.abs(netMinor)));
              const isOpen = openId === tag.id;
              return (
                <motion.li
                  key={tag.id}
                  layout="position"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="border-b border-rule bg-surface last:rounded-b-lg last:border-b-0"
                >
                  <div className={`${LANE_GRID} relative px-4 py-2 hover:bg-sunken`}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenId(isOpen ? null : tag.id)}
                      className={`truncate text-left text-sm font-medium transition-colors after:absolute after:inset-0 ${isDimmed ? 'text-muted' : ''}`}
                    >
                      {tag.name}
                    </button>
                    <div
                      aria-hidden
                      onPointerMove={onScrub}
                      onClick={() => setOpenId(isOpen ? null : tag.id)}
                      className={`${TRACK_CELL} relative z-[1] h-9 cursor-pointer`}
                    >
                      {years.map((year) => (
                        <span
                          key={year}
                          className="absolute inset-y-0 w-px bg-rule"
                          style={{ left: `${percent(year)}%` }}
                        />
                      ))}
                      {/* The stretch the Tag runs over, drawn from its start. */}
                      <motion.span
                        className="absolute bottom-0 h-px bg-rule-strong"
                        style={{
                          left: `${percent(from)}%`,
                          width: `${percent(to + 1) - percent(from)}%`,
                          originX: 0,
                        }}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1, transition: { delay: index * 0.03 } }}
                      />
                      {tag.months.map(({ key, netMinor }) => (
                        <motion.span
                          key={key}
                          className="absolute bottom-0 rounded-t-sm transition-[background-color,opacity] duration-150"
                          style={{
                            left: `calc(${percent(indexOf(key))}% + 0.5px)`,
                            width: `max(3px, calc(${100 / span}% - 1px))`,
                            background:
                              key === scrubKey
                                ? 'var(--color-accent)'
                                : netMinor > 0
                                  ? 'var(--color-ramp-below)'
                                  : 'var(--color-ramp-3)',
                            opacity: scrubKey && key !== scrubKey ? 0.4 : 1,
                          }}
                          initial={{ height: 0 }}
                          animate={{
                            height: `${Math.max(8, (Math.abs(netMinor) / max) * 100)}%`,
                            transition: {
                              type: 'spring',
                              stiffness: 260,
                              damping: 28,
                              delay: index * 0.03 + ((indexOf(key) - from) / span) * 0.4,
                            },
                          }}
                        />
                      ))}
                    </div>
                    <span
                      className={`text-right text-sm transition-colors ${isDimmed ? 'text-muted' : ''}`}
                    >
                      {isDimmed ? (
                        '–'
                      ) : (
                        <RollingAmount text={money(month?.netMinor ?? tag.totalMinor ?? 0)} />
                      )}
                    </span>
                  </div>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <LaneDetail tag={tag} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.li>
              );
            })}
          </AnimatePresence>
          {lanes.length === 0 && (
            <li className="p-4 text-sm text-muted">No Tag matches “{query}”.</li>
          )}
        </ul>
      </div>
      <p className="text-xs text-muted">
        Bars are monthly nets, each lane on its own scale; clay bars are money in.
      </p>
      <NothingCounted tags={tags.filter((tag) => tag.months.length === 0)} />
    </div>
  );
}

function LaneDetail({ tag }: { tag: ProtoTag }) {
  const span = useSpan();
  return (
    <div className="grid gap-x-10 gap-y-5 border-t border-rule bg-paper px-4 py-5 md:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3">
        <p className="text-sm text-ink-soft tabular-nums">{span(tag)}</p>
        <OutAndIn tag={tag} />
        <CategoryBars categories={tag.categories} />
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <h3 className={GROUP_LABEL_CLASS}>Recent Transactions</h3>
        <RecentList tag={tag} />
        <TagLinks tag={tag} />
      </div>
    </div>
  );
}
