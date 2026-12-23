'use client';

import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { RollingAmount } from '@/components/rolling-amount';
import { CARD_CLASS, GROUP_LABEL_CLASS } from '@/components/surface';
import { daysBetween } from '@/lib/dates';
import { bySpend, matches, type ProtoTag, type VariantProps } from './model';
import {
  FilterInput,
  NothingCounted,
  OutAndIn,
  RecentList,
  Segments,
  TagLinks,
  useMoney,
  useSpan,
} from './parts';

const TOTAL = { key: 'total', label: 'Total' } as const;
const SHARE = { key: 'share', label: 'Share of net' } as const;
const PER_DAY = { key: 'day', label: 'Per day' } as const;
type Basis = 'total' | 'share' | 'day';

const daysOf = ({ dates }: ProtoTag) =>
  dates ? daysBetween(dates.firstDate, dates.lastDate) + 1 : 1;

/** The two Tags sharing the most Categories, the larger ones on a tie: a comparison to open on. */
function likeliestPair(tags: ProtoTag[]): string[] {
  const shared = (a: ProtoTag, b: ProtoTag) =>
    a.categories.filter(({ id }) => b.categories.some((other) => other.id === id)).length;
  const pairs = tags.flatMap((a, i) =>
    tags.slice(i + 1).map((b) => ({ ids: [a.id, b.id], count: shared(a, b) })),
  );
  const best = pairs.toSorted((a, b) => b.count - a.count)[0];
  return best?.ids ?? tags.map(({ id }) => id);
}

/** How many Tags stand side by side: two on a phone. */
function useMaxPicks() {
  const [max, setMax] = useState(4);
  useEffect(() => {
    const phone = window.matchMedia('(width < 48rem)');
    const read = () => setMax(phone.matches ? 2 : 4);
    read();
    phone.addEventListener('change', read);
    return () => phone.removeEventListener('change', read);
  }, []);
  return max;
}

/** C: Tags fly from a pool into columns; their Categories line up on one scale. */
export function VariantC({ tags, isAllTime }: VariantProps) {
  const fmt = useFormatter();
  const money = useMoney();
  const span = useSpan();
  const max = useMaxPicks();
  const [query, setQuery] = useState('');
  const [asked, setAsked] = useState<Basis>('total');
  const counted = tags.filter((tag) => tag.totalMinor !== null).sort(bySpend);
  const [pickedIds, setPickedIds] = useState(() => likeliestPair(counted));

  // A Tag's dates are of all time, so a day's average needs its total of all time too.
  const basis = asked === 'day' && !isAllTime ? 'total' : asked;
  const picked = pickedIds.slice(-max).flatMap((id) => counted.find((tag) => tag.id === id) ?? []);
  const pool = counted.filter((tag) => !picked.includes(tag) && matches(tag, query));

  const pick = (id: string) => setPickedIds([...picked.map((tag) => tag.id), id].slice(-max));
  const drop = (id: string) =>
    setPickedIds(picked.map((tag) => tag.id).filter((other) => other !== id));

  /** An amount on the chosen basis, as a number to scale by and as text. */
  const read = (tag: ProtoTag, minor: number) => {
    if (basis === 'share') {
      const share = tag.totalMinor ? minor / tag.totalMinor : 0;
      return { value: share, text: fmt.percent(share) };
    }
    const amount = basis === 'day' ? Math.round(minor / daysOf(tag)) : minor;
    return { value: -amount, text: fmt.amount(amount) };
  };

  const labels = new Map(
    picked.flatMap((tag) => tag.categories.map(({ id, label }) => [id, label] as const)),
  );
  const cell = (tag: ProtoTag, id: string) => tag.categories.find((category) => category.id === id);
  const rows = [...labels]
    .map(([id, label]) => {
      const cells = picked.map((tag) => {
        const category = cell(tag, id);
        return category && { ...read(tag, category.totalMinor), href: category.href };
      });
      return { id, label, cells, weight: Math.max(...cells.map((c) => c?.value ?? 0)) };
    })
    .sort((a, b) => b.weight - a.weight);
  const scale = Math.max(
    0.0001,
    ...rows.flatMap((row) => row.cells.map((c) => Math.abs(c?.value ?? 0))),
  );
  const columns = { gridTemplateColumns: `repeat(${Math.max(1, picked.length)}, minmax(0, 1fr))` };

  return (
    <LayoutGroup>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterInput value={query} onChange={setQuery} />
          <Segments
            label="Compare by"
            options={isAllTime ? [TOTAL, SHARE, PER_DAY] : [TOTAL, SHARE]}
            value={basis}
            onChange={setAsked}
          />
        </div>

        <ul aria-label="Tags to compare" className="flex flex-wrap gap-2">
          {pool.map((tag) => (
            <li key={tag.id}>
              <motion.button
                type="button"
                layoutId={`tag-${tag.id}`}
                whileTap={{ scale: 0.96 }}
                onClick={() => pick(tag.id)}
                style={{ borderRadius: 8 }}
                className="touch-target flex items-baseline gap-2 border border-rule bg-surface px-3 py-1.5 text-sm hover:border-rule-strong hover:bg-sunken"
              >
                <span className="font-medium">{tag.name}</span>
                <span className="text-xs text-muted tabular-nums">
                  {fmt.amount(tag.totalMinor!, { isWhole: true })}
                </span>
              </motion.button>
            </li>
          ))}
          {pool.length === 0 && (
            <li className="text-sm text-muted">
              {query ? `No other Tag matches “${query}”.` : 'Every Tag is in the comparison.'}
            </li>
          )}
        </ul>

        {picked.length === 0 ? (
          <p className="rounded-lg border border-dashed border-rule-strong p-10 text-center text-sm text-muted">
            Pick a Tag to read it, or several to compare them.
          </p>
        ) : (
          <motion.div layout="position" className={`${CARD_CLASS} overflow-hidden`}>
            <div className="grid divide-x divide-rule" style={columns}>
              {picked.map((tag) => (
                <div key={tag.id} className="flex min-w-0 flex-col gap-1 p-3 sm:p-4">
                  <motion.div
                    layoutId={`tag-${tag.id}`}
                    style={{ borderRadius: 8 }}
                    className="flex items-center justify-between gap-1 bg-accent-tint px-3 py-1.5 text-sm"
                  >
                    <span className="truncate font-medium">{tag.name}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${tag.name}`}
                      onClick={() => drop(tag.id)}
                      className="touch-target rounded-md px-1.5 text-ink-soft hover:bg-sunken hover:text-ink"
                    >
                      ×
                    </button>
                  </motion.div>
                  <Link
                    href={tag.totalHref}
                    className="mt-2 font-display text-lg tracking-tight tabular-nums hover:underline sm:text-2xl"
                  >
                    <RollingAmount
                      text={money(
                        basis === 'day'
                          ? Math.round(tag.totalMinor! / daysOf(tag))
                          : tag.totalMinor!,
                      )}
                    />
                  </Link>
                  <p className="text-xs text-muted tabular-nums">
                    {span(tag)}
                    {basis === 'day' && ` · per day over ${daysOf(tag)} days`}
                  </p>
                  <OutAndIn tag={tag} />
                </div>
              ))}
            </div>

            <ul aria-label="Categories compared" className="border-t border-rule py-2">
              <AnimatePresence initial={false} mode="popLayout">
                {rows.map((row) => (
                  <motion.li
                    key={row.id}
                    layout="position"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, transition: { duration: 0.1 } }}
                    className="py-1.5 hover:bg-sunken"
                  >
                    <p
                      className={`px-3 text-xs sm:px-4 ${row.id === 'unclassified' ? 'text-warning' : 'text-muted'}`}
                    >
                      {row.label}
                    </p>
                    <div className="grid" style={columns}>
                      {row.cells.map((value, column) => (
                        <div key={picked[column]!.id} className="min-w-0 px-3 sm:px-4">
                          {value ? (
                            <Link
                              href={value.href}
                              aria-label={`${row.label}, ${picked[column]!.name}: ${value.text}`}
                              className="flex flex-col gap-1 text-sm hover:underline"
                            >
                              <RollingAmount text={value.text} />
                              <span aria-hidden className="h-1.5">
                                <motion.span
                                  className={`block h-full rounded-sm ${value.value < 0 ? 'bg-ramp-below' : 'bg-ramp-3'}`}
                                  initial={{ width: 0 }}
                                  animate={{ width: `${(Math.abs(value.value) / scale) * 100}%` }}
                                />
                              </span>
                            </Link>
                          ) : (
                            <span className="text-sm text-muted">–</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>

            <div className="grid divide-x divide-rule border-t border-rule" style={columns}>
              {picked.map((tag) => (
                <div key={tag.id} className="flex min-w-0 flex-col gap-2 p-3 sm:p-4">
                  <h3 className={GROUP_LABEL_CLASS}>Recent Transactions</h3>
                  <RecentList tag={tag} limit={picked.length === 1 ? undefined : 3} />
                  <TagLinks tag={tag} />
                </div>
              ))}
            </div>
          </motion.div>
        )}
        <p className="text-xs text-muted">
          One scale across every column. Tags are never added up: a Transaction can carry several.
        </p>
        <NothingCounted tags={tags.filter((tag) => tag.totalMinor === null)} />
      </div>
    </LayoutGroup>
  );
}
