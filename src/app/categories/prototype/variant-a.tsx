'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { RollingAmount } from '@/components/rolling-amount';
import {
  GHOST_BUTTON_CLASS,
  GROUP_LABEL_CLASS,
  KEY_FIGURE_AMOUNT_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { bySize, sum, type ProtoNode, type VariantProps } from './model';
import { CategoryDetail, NodeLinks, NotDrawn, useMoney, useWidth } from './parts';

/** PROTOTYPE A, Flow: money in, through one bar, to the groups; a group unfolds in place. */

const PLOT = 440;
const BAR = 10;
const MIN_SLOT = 42;
const NARROW = 720;
const LEFT_OVER = 'left-over';
const SHORTFALL = 'shortfall';

interface Placed {
  node: ProtoNode;
  y: number;
  h: number;
  /** Where its ribbon meets the bar it comes from (or runs to), from that bar's top. */
  offset: number;
}

interface Column {
  items: Placed[];
  height: number;
}

/** Nodes stacked down a column, each with room for its label however thin it is. */
function stack(nodes: readonly ProtoNode[], scale: number): Column {
  const heights = nodes.map((node) => Math.max(1.5, node.total * scale));
  const slots = heights.map((height) => Math.max(MIN_SLOT, height + 8));
  return {
    height: sum(slots),
    items: nodes.map((node, i) => ({
      node,
      h: heights[i]!,
      y: sum(slots.slice(0, i)) + (slots[i]! - heights[i]!) / 2,
      offset: sum(nodes.slice(0, i).map((before) => before.total)) * scale,
    })),
  };
}

const shift = (column: Column, by: number): Placed[] =>
  column.items.map((item) => ({ ...item, y: item.y + by }));

function ribbon(x0: number, y0: number, x1: number, y1: number, h: number): string {
  const mid = (x0 + x1) / 2;
  return `M ${x0} ${y0} C ${mid} ${y0} ${mid} ${y1} ${x1} ${y1} L ${x1} ${y1 + h} C ${mid} ${y1 + h} ${mid} ${y0 + h} ${x0} ${y0 + h} Z`;
}

/** The columns' left edges, by width and by whether a group is unfolded. */
function columnsOf(width: number, isOpen: boolean) {
  if (width < NARROW) {
    const end = width - 180;
    return { income: 0, pool: 0, group: isOpen ? 0 : end, category: end };
  }
  return isOpen
    ? { income: 150, pool: width * 0.32, group: width * 0.54, category: width - 230 }
    : { income: 150, pool: width * 0.4, group: width - 260, category: width - 230 };
}

const spare = (id: string, name: string, total: number): ProtoNode => ({
  id,
  name,
  total,
  count: 0,
  color: 'var(--color-rule-strong)',
  intervals: [],
});

export function VariantA({ groups, periodLabel }: VariantProps) {
  const { ref, width } = useWidth();
  const money = useMoney();
  const fmt = useFormatter();
  const [openId, setOpenId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [pointedId, setPointedId] = useState<string | null>(null);

  const sources = bySize(groups.filter((g) => g.type === 'income').flatMap((g) => g.categories));
  const targets = bySize(groups.filter((g) => g.type !== 'income'));
  const moneyIn = sum(sources.map((node) => node.total));
  const moneyOut = sum(targets.map((node) => node.total));
  const net = moneyIn - moneyOut;
  const scale = PLOT / Math.max(1, moneyIn, moneyOut);

  const left = stack(net < 0 ? [...sources, spare(SHORTFALL, 'Shortfall', -net)] : sources, scale);
  const right = stack(net > 0 ? [...targets, spare(LEFT_OVER, 'Left over', net)] : targets, scale);
  const open = targets.find((group) => group.id === openId);
  const inner = stack(open ? bySize(open.categories) : [], scale);
  const height = Math.max(PLOT, left.height, right.height, inner.height);
  const poolY = (height - PLOT) / 2;
  const incomes = shift(left, (height - left.height) / 2);
  const outs = shift(right, (height - right.height) / 2);
  const openAt = outs.find((item) => item.node.id === openId);
  const innerTop = openAt ? openAt.y + openAt.h / 2 - inner.height / 2 : 0;
  const categories = shift(inner, Math.min(Math.max(0, innerTop), height - inner.height));

  const isNarrow = width < NARROW;
  const x = columnsOf(width, Boolean(open));
  const category = open?.categories.find((item) => item.id === categoryId);
  const share = (value: number) => fmt.percent(value / Math.max(1, moneyOut));

  const toggle = (id: string) => {
    setOpenId(id === openId ? null : id);
    setCategoryId(null);
  };
  /** How strongly a group's ribbon shows: the open one, else the pointed one, leads. */
  const strength = (id: string) => {
    const lead = openId ?? pointedId;
    if (isNarrow && openId) return 0;
    if (!lead) return 0.38;
    return id === lead ? 0.6 : 0.12;
  };

  return (
    <div className="flex flex-col gap-6">
      <dl className="flex flex-wrap gap-x-12 gap-y-3">
        {(
          [
            ['Money in', moneyIn],
            ['Money out', moneyOut],
            [net < 0 ? 'Shortfall' : 'Left over', Math.abs(net)],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt className={GROUP_LABEL_CLASS}>{label}</dt>
            <dd className={KEY_FIGURE_AMOUNT_CLASS}>
              <RollingAmount text={money(value)} />
            </dd>
          </div>
        ))}
      </dl>

      <div ref={ref} className="relative overflow-hidden" style={{ height }}>
        {width > 0 && (
          <>
            <svg width={width} height={height} aria-hidden className="absolute inset-0">
              {!isNarrow &&
                incomes.map(({ node, y, h, offset }) => (
                  <motion.path
                    key={node.id}
                    fill={node.color}
                    initial={{ d: ribbon(x.income, y, x.income, y, h), opacity: 0 }}
                    animate={{
                      d: ribbon(x.income + BAR, y, x.pool, poolY + offset, h),
                      opacity: open ? 0.08 : 0.2,
                    }}
                  />
                ))}
              {outs.map(({ node, y, h, offset }) => (
                <motion.path
                  key={node.id}
                  fill={node.color}
                  initial={{
                    d: ribbon(x.pool, poolY + offset, x.pool, poolY + offset, h),
                    opacity: 0,
                  }}
                  animate={{
                    d: ribbon(x.pool + BAR, poolY + offset, x.group, y, h),
                    opacity: strength(node.id),
                  }}
                />
              ))}
              <AnimatePresence>
                {openAt &&
                  categories.map(({ node, y, h, offset }) => {
                    const from = openAt.y + offset;
                    const folded = ribbon(x.group, from, x.group, from, h);
                    const isLead = [pointedId, categoryId].includes(node.id);
                    return (
                      <motion.path
                        key={node.id}
                        fill={node.color}
                        initial={{ d: folded, opacity: 0 }}
                        animate={{
                          d: ribbon(x.group + BAR, from, x.category, y, h),
                          opacity: isLead ? 0.65 : 0.32,
                        }}
                        exit={{ d: folded, opacity: 0 }}
                      />
                    );
                  })}
              </AnimatePresence>
            </svg>

            <motion.span
              aria-hidden
              className="absolute rounded-sm bg-ink"
              style={{ width: BAR, height: PLOT, top: poolY }}
              initial={false}
              animate={{ left: x.pool, opacity: isNarrow && open ? 0 : 1 }}
            />

            {!isNarrow &&
              incomes.map(({ node, y, h }) => (
                <div key={node.id} className="absolute inset-x-0" style={{ top: y, height: h }}>
                  <span
                    className="absolute inset-y-0 rounded-sm"
                    style={{ left: x.income, width: BAR, background: node.color }}
                  />
                  <span
                    className="absolute top-1/2 -translate-y-1/2 pr-3 text-right text-sm leading-tight"
                    style={{ width: x.income }}
                  >
                    <span className="block truncate">{node.name}</span>
                    <span className="block text-xs text-muted tabular-nums">
                      {money(node.total)}
                    </span>
                  </span>
                </div>
              ))}

            {outs.map(({ node, y, h }) => {
              const isOpen = node.id === openId;
              const isHidden = isNarrow && Boolean(open) && !isOpen;
              return (
                <FlowNode
                  key={node.id}
                  node={node}
                  x={x.group}
                  y={y}
                  h={h}
                  room={open && !isNarrow ? x.category - x.group - BAR : width - x.group - BAR}
                  note={
                    node.id === LEFT_OVER
                      ? `${fmt.percent(net / moneyIn)} of money in`
                      : share(node.total)
                  }
                  opacity={isHidden ? 0 : open && !isOpen ? 0.5 : 1}
                  isLabelled={!(isNarrow && isOpen)}
                  isDisabled={node.id === LEFT_OVER || isHidden}
                  isExpanded={isOpen}
                  onPoint={setPointedId}
                  onPick={() => toggle(node.id)}
                />
              );
            })}
            <AnimatePresence>
              {categories.map(({ node, y, h }) => (
                <FlowNode
                  key={node.id}
                  node={node}
                  x={x.category}
                  y={y}
                  h={h}
                  from={x.group}
                  room={width - x.category - BAR}
                  note={share(node.total)}
                  opacity={1}
                  isLabelled
                  isExpanded={node.id === categoryId}
                  onPoint={setPointedId}
                  onPick={() => setCategoryId(node.id === categoryId ? null : node.id)}
                />
              ))}
            </AnimatePresence>
          </>
        )}
      </div>
      <NotDrawn nodes={groups.filter((group) => group.type !== 'income')} />

      <AnimatePresence mode="wait" initial={false}>
        {open && (
          <motion.section
            key={category?.id ?? open.id}
            aria-label={category?.name ?? open.name}
            className="flex flex-col gap-4 border-t border-rule pt-5"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 className={SECTION_TITLE_CLASS}>
                {category ? `${open.name} › ${category.name}` : open.name}
              </h2>
              <button
                type="button"
                className={GHOST_BUTTON_CLASS}
                onClick={() => (category ? setCategoryId(null) : setOpenId(null))}
              >
                {category ? `Back to ${open.name}` : 'Fold back'}
              </button>
            </div>
            <p className="text-sm text-muted">
              <span className="font-medium text-ink tabular-nums">
                {money((category ?? open).total)}
              </span>{' '}
              · {share((category ?? open).total)} of money out · {periodLabel}
            </p>
            {category ? (
              <CategoryDetail category={category} />
            ) : (
              <>
                <NodeLinks node={open} />
                <NotDrawn nodes={open.categories} />
              </>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}

interface FlowNodeProps {
  node: ProtoNode;
  x: number;
  y: number;
  h: number;
  /** Where it unfolds from. */
  from?: number;
  /** The width its label may take. */
  room: number;
  note: string;
  opacity: number;
  isLabelled: boolean;
  isDisabled?: boolean;
  isExpanded: boolean;
  onPoint: (id: string | null) => void;
  onPick: () => void;
}

/** A node's bar and label, one button at least as tall as its slot's label. */
function FlowNode({
  node,
  x,
  y,
  h,
  from,
  room,
  note,
  opacity,
  isLabelled,
  isDisabled,
  isExpanded,
  onPoint,
  onPick,
}: FlowNodeProps) {
  const money = useMoney();
  const tall = Math.max(h, MIN_SLOT - 4);
  const top = y - (tall - h) / 2;
  return (
    <motion.button
      type="button"
      disabled={isDisabled}
      aria-expanded={isDisabled ? undefined : isExpanded}
      aria-label={`${node.name}, ${money(node.total)}, ${note}`}
      onPointerEnter={() => onPoint(node.id)}
      onPointerLeave={() => onPoint(null)}
      onFocus={() => onPoint(node.id)}
      onBlur={() => onPoint(null)}
      onClick={onPick}
      className="absolute top-0 left-0 flex items-center gap-2 rounded-sm text-left enabled:hover:text-accent-ink"
      style={{ height: tall }}
      initial={from === undefined ? false : { x: from, y: top, opacity: 0 }}
      animate={{ x, y: top, opacity }}
      exit={{ x: from ?? x, opacity: 0 }}
    >
      <motion.span
        className="shrink-0 rounded-sm"
        style={{ width: BAR, background: node.color }}
        initial={false}
        animate={{ height: h }}
      />
      {isLabelled && (
        <span
          className={`rounded-md px-1.5 py-0.5 text-sm leading-tight ${isExpanded ? 'bg-paper/80' : ''}`}
          style={{ maxWidth: Math.max(0, room - 8) }}
        >
          <span className="block truncate font-medium">{node.name}</span>
          <span className="block truncate text-xs text-muted tabular-nums">
            {money(node.total)} · {note}
          </span>
        </span>
      )}
    </motion.button>
  );
}
