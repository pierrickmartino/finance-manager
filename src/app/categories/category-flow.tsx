'use client';

import type { Formatter } from '@/lib/format';
import { KeyFigure, KeyFigures } from '@/components/key-figures';
import { TotalAmount } from '@/components/total-amount';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  startTransition,
  useEffect,
  useOptimistic,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { isPlainClick } from '@/components/period-segments';

import { GROUP_LABEL_CLASS, ROW_LINK_CLASS } from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import { FlowEntry } from './category-flow-entry';
import {
  layoutFlow,
  ribbonPath,
  type CategoryFlow as Flow,
  type FlowGroupName,
  type FlowNode,
  type PlacedNode,
} from './flow';
import { categoriesHref, type CategoriesPageLocation } from './location';

const SPRING = { type: 'spring', stiffness: 210, damping: 30 } as const;
const STILL = { duration: 0 } as const;

/** Under this width the money in and the middle bar make way for an open group. */
const NARROW_PX = 720;

/** The columns' left edges, in % of the flow's width. */
const COLUMNS = {
  wide: { sources: 17, bar: 42, targets: 76, parts: 80 },
  wideOpen: { sources: 17, bar: 32, targets: 53, parts: 80 },
  narrow: { sources: 0, bar: 0, targets: 46, parts: 46 },
  narrowOpen: { sources: 0, bar: 0, targets: 0, parts: 46 },
} as const;

/** How strongly a ribbon shows. */
const OPACITY = { source: 0.18, idle: 0.38, lead: 0.6, dimmed: 0.12 } as const;

interface CategoryFlowProps {
  flow: Flow;
  location: CategoriesPageLocation;
}

/** Whether the flow is too narrow for its three columns; the server draws it wide. */
function useIsNarrow() {
  const ref = useRef<HTMLDivElement>(null);
  const [isNarrow, setIsNarrow] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setIsNarrow(entry!.contentRect.width < NARROW_PX),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, isNarrow };
}

/**
 * The Categories page's way in: the Period's money in, by Category, running to the groups it went
 * to. Each node links to its group (or Category), which unfolds in place while the page reads its
 * detail. A second click on an open one closes it.
 */
export function CategoryFlow({ flow, location }: CategoryFlowProps) {
  const router = useRouter();
  const fmt = useFormatter();
  const isReduced = useReducedMotion();
  const { ref, isNarrow } = useIsNarrow();
  // What was clicked shows as open at once, before its detail has been read.
  const [shown, setShown] = useOptimistic<CategoriesPageLocation>(location);
  const [pointedId, setPointedId] = useState<string | null>(null);

  const layout = layoutFlow(flow, { openId: shown.groupId, isNarrow });
  const isOpen = layout.parts.length > 0;
  const x = COLUMNS[isNarrow ? (isOpen ? 'narrowOpen' : 'narrow') : isOpen ? 'wideOpen' : 'wide'];
  const isAlone = isNarrow && isOpen;
  const money = (minor: number) => fmt.amount(minor, { currency: BASE_CURRENCY, isWhole: true });

  const isShown = ({ groupId, categoryId }: Pick<FlowNode, 'groupId' | 'categoryId'>) =>
    groupId === shown.groupId && (!categoryId || categoryId === shown.categoryId);
  /** Where a node leads: its group or Category, or back out of it once it is open. */
  const nextOf = (node: Pick<FlowNode, 'groupId' | 'categoryId'>): CategoriesPageLocation => {
    const { period } = shown;
    if (!isShown(node)) return { period, groupId: node.groupId, categoryId: node.categoryId };
    // Out of a Category to its group; out of a group read whole, to none.
    return node.categoryId || shown.categoryId ? { period, groupId: node.groupId } : { period };
  };
  const linkTo = (next: CategoriesPageLocation) => ({
    href: categoriesHref(next),
    onClick: (event: MouseEvent) => {
      if (!isPlainClick(event)) return;
      event.preventDefault();
      startTransition(() => {
        setShown(next);
        router.push(categoriesHref(next), { scroll: false });
      });
    },
  });
  const entryOf = (node: FlowNode) => ({
    ...linkTo(nextOf(node)),
    isCurrent: isShown(node),
    onPoint: setPointedId,
  });

  const isOpenTarget = (item: PlacedNode) => isOpen && item.node?.id === shown.groupId;
  const targetOpacity = (item: PlacedNode) => {
    if (isAlone) return 0;
    if (isOpen) return isOpenTarget(item) ? OPACITY.lead : OPACITY.dimmed;
    if (!pointedId) return OPACITY.idle;
    return item.node?.id === pointedId ? OPACITY.lead : OPACITY.dimmed;
  };
  const colorOf = (item: PlacedNode) => item.node?.color ?? 'var(--color-rule-strong)';
  const shareOf = (minor: number, whole: number, words: string) =>
    `${fmt.percent(minor / whole)} of money ${words}`;

  return (
    // Every movement below takes this transition, so reduced motion stills them all.
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <nav aria-label="Category groups" className="flex min-w-0 flex-col gap-5">
        <FlowFigures flow={flow} fmt={fmt} />
        <div ref={ref}>
          {layout.height > 0 ? (
            <motion.div
              className="relative overflow-hidden"
              initial={false}
              animate={{ height: layout.height }}
            >
              <svg
                aria-hidden
                viewBox={`0 0 100 ${layout.height}`}
                preserveAspectRatio="none"
                className="absolute inset-x-0 top-0 w-full"
                style={{ height: layout.height }}
              >
                {!isNarrow &&
                  layout.sources.map((item) => (
                    <Ribbon
                      key={item.node?.id ?? item.kind}
                      color={colorOf(item)}
                      opacity={OPACITY.source}
                      from={{ x: x.sources, ...item }}
                      to={{ x: x.bar, top: item.fromTop, height: item.fromHeight }}
                    />
                  ))}
                {layout.targets.map((item) => (
                  <Ribbon
                    key={item.node?.id ?? item.kind}
                    color={isOpen && !isOpenTarget(item) ? 'var(--color-muted)' : colorOf(item)}
                    opacity={targetOpacity(item)}
                    from={{ x: x.bar, top: item.fromTop, height: item.fromHeight }}
                    to={{ x: x.targets, ...item }}
                  />
                ))}
                <AnimatePresence>
                  {layout.parts.map((item) => (
                    <Ribbon
                      key={item.node!.id}
                      color={colorOf(item)}
                      opacity={
                        [pointedId, shown.categoryId].includes(item.node!.id)
                          ? OPACITY.lead
                          : OPACITY.idle
                      }
                      from={{ x: x.targets, top: item.fromTop, height: item.fromHeight }}
                      to={{ x: x.parts, ...item }}
                    />
                  ))}
                </AnimatePresence>
              </svg>
              <motion.span
                aria-hidden
                className="absolute w-2.5 rounded-sm bg-ink"
                initial={false}
                animate={{
                  left: `${x.bar}%`,
                  top: layout.bar.top,
                  height: layout.bar.height,
                  opacity: isAlone ? 0 : 1,
                }}
              />
              {!isNarrow && (
                <ul aria-label="Money in">
                  {layout.sources.map((item) => (
                    <FlowEntry
                      key={item.node?.id ?? item.kind}
                      item={item}
                      name={item.node?.name ?? 'Shortfall'}
                      amount={money(item.valueMinor)}
                      color={colorOf(item)}
                      x={x.sources}
                      side="before"
                      room={x.sources}
                      link={item.node && entryOf(item.node)}
                    />
                  ))}
                </ul>
              )}
              <ul aria-label="Money out">
                {layout.targets
                  .filter((item) => !isAlone || isOpenTarget(item))
                  .map((item) => (
                    <FlowEntry
                      key={item.node?.id ?? item.kind}
                      item={item}
                      name={item.node?.name ?? 'Left over'}
                      amount={money(item.valueMinor)}
                      note={
                        item.node
                          ? shareOf(item.valueMinor, flow.outMinor, 'out')
                          : shareOf(item.valueMinor, flow.inMinor, 'in')
                      }
                      color={colorOf(item)}
                      x={x.targets}
                      // Beside an open group the ribbons to its Categories need the room after it.
                      side={isOpen && !isAlone ? 'before' : 'after'}
                      room={
                        isAlone ? x.parts : isOpen ? x.targets - x.bar - 1 : 100 - x.targets - 1
                      }
                      isDimmed={isOpen && !isOpenTarget(item)}
                      isOnRibbon={isOpen && !isAlone}
                      hasGround={isAlone}
                      link={item.node && entryOf(item.node)}
                    />
                  ))}
              </ul>
              <ul aria-label="Categories of the open group">
                <AnimatePresence>
                  {layout.parts.map((item) => (
                    <FlowEntry
                      key={item.node!.id}
                      item={item}
                      name={item.node!.name}
                      amount={money(item.valueMinor)}
                      note={shareOf(item.valueMinor, flow.outMinor, 'out')}
                      color={colorOf(item)}
                      x={x.parts}
                      unfoldsFrom={x.targets}
                      side="after"
                      room={100 - x.parts - 1}
                      link={entryOf(item.node!)}
                    />
                  ))}
                </AnimatePresence>
              </ul>
            </motion.div>
          ) : (
            <p className="text-sm text-muted">Nothing classified in the Period.</p>
          )}
        </div>
        <div className="flex flex-col gap-1.5 text-sm">
          <GroupNames label="Income groups" groups={flow.incomeGroups}>
            {(group) => <GroupName group={group} {...entryOf(asNode(group))} />}
          </GroupNames>
          <GroupNames label="Nothing to draw" groups={flow.undrawn}>
            {(group) => <GroupName group={group} {...entryOf(asNode(group))} />}
          </GroupNames>
          <p className="text-xs text-muted">
            Classified Transactions only: Transfers and what is Unclassified are left out.
          </p>
        </div>
      </nav>
    </MotionConfig>
  );
}

const asNode = ({ id, name }: FlowGroupName): FlowNode => ({
  id,
  name,
  groupId: id,
  valueMinor: 0,
  color: '',
  parts: [],
});

/** Money in, money out and what the one leaves of the other. */
function FlowFigures({ flow, fmt }: { flow: Flow; fmt: Formatter }) {
  const figures = [
    { id: 'flow-in', label: 'Money in', minor: flow.inMinor },
    { id: 'flow-out', label: 'Money out', minor: flow.outMinor },
    {
      id: 'flow-net',
      label: flow.netMinor < 0 ? 'Shortfall' : 'Left over',
      minor: Math.abs(flow.netMinor),
    },
  ];
  return (
    <KeyFigures>
      {figures.map(({ id, label, minor }) => (
        <KeyFigure key={id} id={id} label={label}>
          <TotalAmount minor={minor} fmt={fmt} isRolling />
        </KeyFigure>
      ))}
    </KeyFigures>
  );
}

type End = Parameters<typeof ribbonPath>[0];

interface RibbonProps {
  from: End;
  to: End;
  color: string;
  opacity: number;
}

/** A band of money between two nodes, growing out of the one it leaves. */
function Ribbon({ from, to, color, opacity }: RibbonProps) {
  const folded = { d: ribbonPath(from, from), opacity: 0 };
  return (
    <motion.path
      initial={folded}
      animate={{ d: ribbonPath(from, to), opacity }}
      exit={folded}
      style={{ fill: color }}
      className="transition-[fill] duration-200"
    />
  );
}

interface GroupNamesProps {
  label: string;
  groups: readonly FlowGroupName[];
  children: (group: FlowGroupName) => ReactNode;
}

/** The groups the flow doesn't draw as such, still a click away. */
function GroupNames({ label, groups, children }: GroupNamesProps) {
  if (groups.length === 0) return null;
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className={GROUP_LABEL_CLASS}>{label}</span>
      <ul aria-label={label} className="flex flex-wrap gap-x-3 gap-y-1">
        {groups.map((group) => (
          <li key={group.id}>{children(group)}</li>
        ))}
      </ul>
    </div>
  );
}

interface GroupNameProps {
  group: FlowGroupName;
  href: string;
  onClick: (event: MouseEvent) => void;
  isCurrent: boolean;
}

function GroupName({ group, href, onClick, isCurrent }: GroupNameProps) {
  return (
    <Link
      href={href}
      scroll={false}
      onClick={onClick}
      aria-current={isCurrent ? 'page' : undefined}
      className={`pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:items-center ${ROW_LINK_CLASS} ${isCurrent ? 'font-medium text-accent-ink' : 'text-ink-soft'}`}
    >
      {group.name}
    </Link>
  );
}
