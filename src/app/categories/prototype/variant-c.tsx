'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { RollingAmount } from '@/components/rolling-amount';
import type { CategoryGroupType } from '@/server/services/categories';
import { bySize, sum, type ProtoCategory, type ProtoNode, type VariantProps } from './model';
import { CategoryDetail, NotDrawn, Segments, useMoney, useWidth } from './parts';
import { squarify, type Box } from './squarify';

/** PROTOTYPE C, Zoom: the Period as a map; a tile grows to fill it and shows what it holds. */

const HEIGHT = 600;
const HEAD = 46;
const GAP = 3;
const TYPES = [
  { key: 'expense', label: 'Expense' },
  { key: 'income', label: 'Income' },
  { key: 'capital', label: 'Capital' },
] as const;

const boxesOf = (nodes: readonly ProtoNode[], width: number, height: number): Box[] =>
  squarify(
    nodes.map((node) => node.total),
    width,
    height,
  );

/** The Categories' boxes inside their group's, under its heading. */
function inside(nodes: readonly ProtoNode[], group: Box): Box[] {
  const pad = GAP * 2;
  return boxesOf(nodes, Math.max(1, group.w - pad * 2), Math.max(1, group.h - HEAD - pad)).map(
    (box) => ({ ...box, x: group.x + pad + box.x, y: group.y + HEAD + box.y }),
  );
}

/** Where `box` lands once `focus` fills the canvas. */
const seenFrom = (focus: Box, box: Box, width: number): Box => ({
  x: ((box.x - focus.x) / focus.w) * width,
  y: ((box.y - focus.y) / focus.h) * HEIGHT,
  w: (box.w / focus.w) * width,
  h: (box.h / focus.h) * HEIGHT,
});

const placed = (box: Box) => ({
  left: box.x + GAP / 2,
  top: box.y + GAP / 2,
  width: Math.max(0, box.w - GAP),
  height: Math.max(0, box.h - GAP),
});

const tint = (color: string, share: number) =>
  `color-mix(in oklab, ${color} ${share}%, var(--color-surface))`;

export function VariantC({ groups, periodLabel }: VariantProps) {
  const { ref, width } = useWidth();
  const money = useMoney();
  const fmt = useFormatter();
  const [type, setType] = useState<CategoryGroupType>('expense');
  const [groupId, setGroupId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);

  const ofType = groups.filter((group) => group.type === type);
  const drawn = bySize(ofType);
  const total = sum(drawn.map((group) => group.total));
  const group = drawn.find((item) => item.id === groupId);
  const category = group?.categories.find((item) => item.id === categoryId && item.total > 0);
  const subject: ProtoNode | undefined = category ?? group;

  const full: Box = { x: 0, y: 0, w: width, h: HEIGHT };
  const groupBoxes = boxesOf(drawn, width, HEIGHT);
  const groupAt = group ? groupBoxes[drawn.indexOf(group)] : undefined;
  const opened = group ? inside(bySize(group.categories), full) : [];
  const categoryAt =
    group && category
      ? opened[bySize(group.categories).findIndex((item) => item.id === category.id)]
      : undefined;

  const goUp = () => (categoryId ? setCategoryId(null) : setGroupId(null));
  useEffect(() => {
    if (!groupId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (categoryId) setCategoryId(null);
      else setGroupId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [groupId, categoryId]);

  const toType = (next: CategoryGroupType) => {
    setType(next);
    setGroupId(null);
    setCategoryId(null);
  };
  const crumbs = [
    { name: `All ${TYPES.find((option) => option.key === type)!.label}`, go: () => toType(type) },
    ...(group ? [{ name: group.name, go: () => setCategoryId(null) }] : []),
    ...(category ? [{ name: category.name, go: () => {} }] : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          <nav aria-label="Zoom" className="flex min-h-6 flex-wrap items-center gap-1.5 text-sm">
            <AnimatePresence initial={false} mode="popLayout">
              {crumbs.map((crumb, i) => (
                <motion.span
                  key={crumb.name}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  className="flex items-center gap-1.5"
                >
                  {i > 0 && <span className="text-muted">›</span>}
                  {i === crumbs.length - 1 ? (
                    <span aria-current="page">{crumb.name}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={crumb.go}
                      className="touch-target font-medium text-accent-ink hover:underline"
                    >
                      {crumb.name}
                    </button>
                  )}
                </motion.span>
              ))}
            </AnimatePresence>
          </nav>
          <p className="font-display text-4xl tracking-tight tabular-nums sm:text-5xl">
            <RollingAmount text={money(subject?.total ?? total)} />
          </p>
          <p className="text-sm text-muted">
            {subject ? `${fmt.percent(subject.total / Math.max(1, total))} of the type · ` : ''}
            {periodLabel}
          </p>
        </div>
        <Segments label="Type" options={TYPES} value={type} onChange={toType} />
      </div>

      <div
        ref={ref}
        className="relative overflow-hidden rounded-lg bg-surface"
        style={{ height: HEIGHT }}
      >
        {width > 0 &&
          drawn.map((item, i) => {
            const own = groupBoxes[i]!;
            const isIn = item.id === groupId;
            const children = bySize(item.categories);
            // The open group's Categories are laid out afresh for the whole canvas; the others'
            // slide off with their group.
            const base = isIn ? full : groupAt ? seenFrom(groupAt, own, width) : own;
            const childBoxes = isIn
              ? opened
              : inside(children, own).map((box) => (groupAt ? seenFrom(groupAt, box, width) : box));
            const box = categoryAt && isIn ? seenFrom(categoryAt, base, width) : base;
            const isAway = Boolean(group) && !isIn;
            return (
              <div key={item.id} inert={isAway} className="contents">
                <motion.button
                  type="button"
                  disabled={isIn}
                  aria-label={`${item.name}, ${money(item.total)}, ${fmt.percent(item.total / total)}`}
                  onClick={() => setGroupId(item.id)}
                  className="group absolute overflow-hidden rounded-md text-left ring-inset enabled:hover:ring-2 enabled:hover:ring-accent"
                  style={{ background: tint(item.color, 16) }}
                  initial={{ ...placed(box), opacity: 0 }}
                  animate={{ ...placed(box), opacity: isAway ? 0 : 1 }}
                >
                  {own.w > 70 && (
                    <TileText
                      name={item.name}
                      value={money(item.total)}
                      note={fmt.percent(item.total / total)}
                    />
                  )}
                </motion.button>
                {children.map((child, j) => {
                  const plain = childBoxes[j]!;
                  const isFull = child.id === categoryId;
                  const seen =
                    categoryAt && isIn
                      ? isFull
                        ? full
                        : seenFrom(categoryAt, plain, width)
                      : plain;
                  return (
                    <CategoryTile
                      key={child.id}
                      category={child}
                      box={seen}
                      isLive={isIn && !category}
                      isFull={isFull}
                      isHidden={isAway || (Boolean(category) && !isFull)}
                      note={fmt.percent(child.total / item.total)}
                      onOpen={() => setCategoryId(child.id)}
                    />
                  );
                })}
              </div>
            );
          })}
        {drawn.length === 0 && (
          <p className="p-6 text-sm text-muted">Nothing booked in the Period.</p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <NotDrawn nodes={group ? group.categories : ofType} />
        {group && (
          <button
            type="button"
            onClick={goUp}
            className="touch-target text-sm font-medium text-accent-ink hover:underline"
          >
            Zoom out (Esc)
          </button>
        )}
      </div>
    </div>
  );
}

function TileText({ name, value, note }: { name: string; value: string; note: string }) {
  return (
    <span className="absolute inset-x-0 top-0 px-2.5 py-1.5 leading-tight">
      <span className="block truncate text-sm font-medium">{name}</span>
      <span className="block truncate text-xs text-ink-soft tabular-nums">
        {value} · {note}
      </span>
    </span>
  );
}

interface CategoryTileProps {
  category: ProtoCategory;
  box: Box;
  /** Its group fills the canvas, so it can be opened. */
  isLive: boolean;
  isFull: boolean;
  isHidden: boolean;
  note: string;
  onOpen: () => void;
}

function CategoryTile({
  category,
  box,
  isLive,
  isFull,
  isHidden,
  note,
  onOpen,
}: CategoryTileProps) {
  const money = useMoney();
  const isRoomy = box.w > 64 && box.h > 38;
  return (
    <motion.div
      inert={!isLive && !isFull}
      className={`absolute overflow-hidden rounded-md ${isLive || isFull ? '' : 'pointer-events-none'}`}
      initial={{ ...placed(box), opacity: 0 }}
      animate={{
        ...placed(box),
        opacity: isHidden ? 0 : 1,
        backgroundColor: tint(category.color, isFull ? 6 : 34),
      }}
    >
      {isFull ? (
        <motion.div
          className="h-full overflow-y-auto p-5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { delay: 0.2 } }}
        >
          <CategoryDetail category={category} />
        </motion.div>
      ) : (
        <button
          type="button"
          aria-label={`${category.name}, ${money(category.total)}, ${note}`}
          onClick={onOpen}
          className="absolute inset-0 rounded-md ring-inset hover:ring-2 hover:ring-accent"
        >
          {isRoomy && (
            <span className="block text-left">
              <TileText name={category.name} value={money(category.total)} note={note} />
            </span>
          )}
        </button>
      )}
    </motion.div>
  );
}
