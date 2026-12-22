'use client';

import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useRef, useState, type ReactNode } from 'react';
import { SECTION_TITLE_CLASS } from '@/components/surface';
import type { ProtoData } from './data';
import { LINK_CLASS, ProtoPage, Rolling, SPRING, useMoney, useSignedMoney } from './parts';
import { scenesOf, type Label, type Scene } from './scenes';
import type { Slots } from './slots';

/**
 * PROTOTYPE, throwaway. C, Reading: the monthly review as five readings of one figure. The
 * drawing stays put while the readings scroll beside it, and its blocks travel from one to the
 * next: Expense comes apart into its Categories, an interval's Net worth becomes its Profit.
 */

const ALIGN_SHIFT: Record<Label['align'], string> = { left: '0%', center: '-50%', right: '-100%' };

function Drawing({ scene, index }: { scene: Scene; index: number }) {
  const isReduced = useReducedMotion();
  return (
    <div aria-hidden className="relative min-h-0 flex-1">
      <AnimatePresence initial={false}>
        {scene.zero !== null && (
          <motion.div
            key="zero"
            className="absolute inset-x-0 border-t border-rule-strong"
            initial={{ opacity: 0, top: `${scene.zero}%` }}
            animate={{ opacity: 1, top: `${scene.zero}%` }}
            exit={{ opacity: 0 }}
            transition={isReduced ? { duration: 0 } : SPRING}
          />
        )}
        {scene.blocks.map((block, i) => {
          const place = {
            left: `${block.x}%`,
            top: `${block.y}%`,
            width: `${block.width}%`,
            height: `${block.height}%`,
          };
          return (
            <motion.div
              key={block.key}
              className={`absolute rounded-sm transition-colors duration-300 ${block.tone}`}
              initial={{ ...place, opacity: 0 }}
              animate={{ ...place, opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              transition={
                isReduced
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 150, damping: 24, delay: i * 0.012 }
              }
            />
          );
        })}
        {scene.labels.map((label) => (
          <motion.p
            key={`${index}-${label.key}`}
            className={`absolute text-xs whitespace-nowrap tabular-nums ${label.isQuiet ? 'max-w-[26%] truncate text-muted' : ''}`}
            style={{
              left: `${label.x}%`,
              top: `${label.y}%`,
              x: ALIGN_SHIFT[label.align],
              y: label.isCentred ? '-50%' : '0%',
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.25, delay: isReduced ? 0 : 0.3 } }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
          >
            {label.text}
          </motion.p>
        ))}
      </AnimatePresence>
    </div>
  );
}

interface Chapter {
  title: string;
  /** The figure the drawing is about, over it. */
  figureLabel: string;
  figure: number;
  body: ReactNode;
}

function Amount({ value, href }: { value: string; href: string | null | undefined }) {
  const className = 'font-medium text-ink tabular-nums';
  if (!href) return <span className={className}>{value}</span>;
  return (
    <Link href={href} className={`${className} ${LINK_CLASS}`}>
      {value}
    </Link>
  );
}

function FactList({ facts }: { facts: { label: string; value: string; href?: string | null }[] }) {
  return (
    <dl className="mt-6 text-sm">
      {facts.map((fact) => (
        <div key={fact.label} className="flex justify-between gap-4 border-t border-rule py-2">
          <dt className="text-muted">{fact.label}</dt>
          <dd>
            <Amount value={fact.value} href={fact.href} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function useChapters(data: ProtoData): Chapter[] {
  const money = useMoney();
  const signed = useSignedMoney();
  const row = (id: string) => data.rows.find((candidate) => candidate.id === id);
  const income = row('income');
  const expense = row('expense');
  const change = data.netWorth.value - data.worthStart;
  const [largest, second] = data.categories;
  const spent = data.categories.reduce((sum, { total }) => sum + total, 0);
  const share = (value: number) => `${Math.round((value / (spent || 1)) * 100)}%`;
  // No complete interval, no average: a short Period reads its Profit so far instead.
  const average = data.facts.at(-1)?.value ?? null;
  const profit = row('profit')?.value ?? 0;
  const held = data.balances;
  return [
    {
      title: 'Where it stands',
      figureLabel: 'Net worth today',
      figure: data.netWorth.value,
      body: (
        <>
          <p>
            Net worth is <Amount value={money(data.netWorth.value)} href={data.netWorth.href} />{' '}
            today, {change >= 0 ? 'up' : 'down'}{' '}
            <Amount value={money(Math.abs(change))} href={data.netWorth.periodChange?.href} /> over
            the Period.
          </p>
          <FactList
            facts={[
              { label: 'At the start', value: money(data.worthStart) },
              { label: 'Today', value: money(data.netWorth.value), href: data.netWorth.href },
            ]}
          />
        </>
      ),
    },
    {
      title: 'What moved it',
      figureLabel: 'Change in Net worth',
      figure: change,
      body: (
        <>
          <p>
            <Amount value={money(income?.value ?? 0)} href={income?.href} /> came in and{' '}
            <Amount value={money(expense?.value ?? 0)} href={expense?.href} /> went out, a Profit of{' '}
            <Amount value={money(row('profit')?.value ?? 0)} href={row('profit')?.href} />.
          </p>
          <FactList
            facts={data.rows
              .filter(({ id }) => !['income', 'expense', 'profit'].includes(id))
              .map(({ label, value, href }) => ({ label, value: signed(value), href }))}
          />
        </>
      ),
    },
    {
      title: 'Where it went',
      figureLabel: 'Spent, Unclassified included',
      figure: spent,
      body: (
        <>
          {largest && (
            <p>
              {largest.name} took {share(largest.total)} of what was spent
              {second && `, ${second.name} ${share(second.total)}`}.
            </p>
          )}
          <FactList
            facts={data.categories.map(({ name, total, href }) => ({
              label: `${name} · ${share(total)}`,
              value: money(total),
              href,
            }))}
          />
        </>
      ),
    },
    {
      title: `${data.grain === 'month' ? 'Month by month' : `By ${data.grain}`}`,
      figureLabel: average === null ? 'Profit to date' : `Average Profit per ${data.grain}`,
      figure: average ?? profit,
      body: (
        <>
          <p>
            {average === null
              ? `No complete ${data.grain} in this Period to average.`
              : `Profit averaged ${money(average)} per complete ${data.grain}. A paler bar is partial or to date.`}
          </p>
          <FactList
            facts={data.facts.map(({ label, value, href }) => ({
              label,
              value: money(value),
              href,
            }))}
          />
        </>
      ),
    },
    {
      title: 'Where it is held',
      figureLabel: 'Liquid assets',
      figure: held.liquidAssets.total ?? 0,
      body: (
        <>
          <p>
            Across {held.net.accountCount} Accounts, whatever the Period. Each Bank opens its
            Accounts.
          </p>
          <FactList
            facts={held.liquidAssets.items.map(({ name, value, href }) => ({
              label: name,
              value: money(value ?? 0),
              href,
            }))}
          />
        </>
      ),
    },
  ];
}

export function VariantC({ data, slots }: { data: ProtoData; slots: Slots }) {
  const money = useMoney();
  const chapters = useChapters(data);
  const scenes = scenesOf(data, money);
  const [at, setAt] = useState(0);
  const isReduced = useReducedMotion();
  const readings = useRef<(HTMLElement | null)[]>([]);
  const scene = scenes[at] ?? scenes[0]!;
  const chapter = chapters[at] ?? chapters[0]!;

  return (
    <MotionConfig reducedMotion="user">
      <ProtoPage data={data}>
        <div className="grid gap-x-12 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <div className="sticky top-22 z-20 flex h-[46dvh] flex-col self-start bg-paper pb-3 sm:top-14 lg:h-[calc(100dvh-8.5rem)]">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm text-muted">{chapter.figureLabel}</p>
                <p
                  className={`font-display text-4xl tracking-tight lg:text-6xl ${chapter.figure < 0 ? 'text-negative' : ''}`}
                >
                  <Rolling text={money(chapter.figure)} />
                </p>
              </div>
              <nav aria-label="Readings" className="flex gap-1">
                {chapters.map(({ title }, i) => (
                  <button
                    key={title}
                    type="button"
                    aria-label={title}
                    aria-current={i === at || undefined}
                    title={title}
                    onClick={() =>
                      readings.current[i]?.scrollIntoView({
                        behavior: isReduced ? 'instant' : 'smooth',
                        block: 'center',
                      })
                    }
                    className={`touch-target relative size-8 rounded-md text-sm tabular-nums transition-colors ${i === at ? 'text-accent-ink' : 'text-muted hover:text-ink'}`}
                  >
                    {i === at && (
                      <motion.span
                        layoutId="reading"
                        transition={SPRING}
                        className="absolute inset-0 rounded-md bg-accent-tint"
                      />
                    )}
                    <span className="relative">{i + 1}</span>
                  </button>
                ))}
              </nav>
            </div>
            <div className="mt-4 flex min-h-0 flex-1 flex-col border-t border-rule pt-2">
              <Drawing scene={scene} index={at} />
            </div>
          </div>
          <div>
            {chapters.map(({ title, body }, i) => (
              <motion.section
                key={title}
                ref={(element: HTMLElement | null) => {
                  readings.current[i] = element;
                }}
                onViewportEnter={() => setAt(i)}
                // The line it must cross: low enough to clear the drawing on a phone.
                viewport={{ margin: '-70% 0px -29% 0px' }}
                className={`flex min-h-[60dvh] flex-col justify-center py-10 transition-opacity duration-300 lg:min-h-[80dvh] ${i === at ? '' : 'lg:opacity-40 lg:focus-within:opacity-100'}`}
              >
                <h2 className={SECTION_TITLE_CLASS}>{title}</h2>
                <div className="mt-2 text-xl leading-relaxed text-pretty text-ink-soft">{body}</div>
              </motion.section>
            ))}
          </div>
        </div>
        <section className="relative z-20 flex flex-col gap-8 border-t border-rule bg-paper pt-8">
          <h2 className={SECTION_TITLE_CLASS}>The full figures</h2>
          {/* Its Card Period would leave the prototype. */}
          <div className="[&_*:has(>select)]:hidden">{slots.statement}</div>
          {slots.intervals}
          <div className="grid gap-5 xl:grid-cols-2">
            {slots.recent}
            {slots.fx}
          </div>
        </section>
      </ProtoPage>
    </MotionConfig>
  );
}
