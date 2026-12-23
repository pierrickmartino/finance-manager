'use client';

import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';
import {
  GHOST_BUTTON_CLASS,
  LIST_ITEM_CLASS,
  SEGMENTED_CONTROL_CLASS,
  SEGMENT_CLASS,
} from '@/components/surface';
import { Input } from '@/components/ui/input';
import {
  layOutFlow,
  ribbonPath,
  type FlowRule,
  type PlacedRule,
  type PlacedTarget,
} from './flow-layout';
import type { RuleOrder } from './use-rule-order';
import { ruleHref, type RuleGroupBy } from './view';

export interface RuleFlowItem extends FlowRule {
  enabled: boolean;
  /** 1-based place in the run order. */
  position: number;
}

interface RuleFlowProps {
  /** The Rules the filter shows, in run order. */
  rules: RuleFlowItem[];
  groupBy: RuleGroupBy;
  /** How many Rules there are, filtered or not. */
  total: number;
  selectedId: string | undefined;
  query: string;
  drag: Pick<RuleOrder, 'dragged' | 'isPending' | 'handleProps' | 'dropProps'>;
}

const GROUP_BY_LABELS: Record<RuleGroupBy, { option: string; unset: string; plural: string }> = {
  category: { option: 'Category', unset: 'No Category', plural: 'Categories' },
  payee: { option: 'Payee', unset: 'No Payee', plural: 'Payees' },
};

/** What is under the pointer or focus: a Rule, or a target with every Rule flowing into it. */
type Pointed = { type: 'rule' | 'target'; key: string } | null;

const targetKeyOf = (rule: FlowRule, by: RuleGroupBy) => rule.grouping[by]?.id ?? '';

/**
 * Every Rule flowing into the Category or the Payee it sets (`?group=`), by a ribbon as thick as
 * the Transactions it matches, under a filter (`?q=`). Rules are numbered by run order; dragging
 * one by its handle onto another gives it that one's place. How it moves, and that it doesn't
 * under reduced motion, comes from the `MotionConfig` around it.
 */
export function RuleFlow({ rules, groupBy, total, selectedId, query, drag }: RuleFlowProps) {
  return (
    <nav aria-label="Rules list" aria-busy={drag.isPending} className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <GroupByToggle groupBy={groupBy} selectedId={selectedId} query={query} />
        <FilterForm groupBy={groupBy} selectedId={selectedId} query={query} />
      </div>
      {rules.length === 0 ? (
        <p className="text-sm text-muted">
          {total === 0
            ? 'No Rules yet. Create one to classify imports.'
            : `No Rule matches "${query}".`}
        </p>
      ) : (
        <>
          <p className="text-xs text-muted">
            A ribbon is as thick as the Transactions its Rule matches now, dashed while the Rule is
            disabled. #1 runs first.
          </p>
          <Flow rules={rules} groupBy={groupBy} selectedId={selectedId} query={query} drag={drag} />
        </>
      )}
    </nav>
  );
}

function Flow({ rules, groupBy, selectedId, query, drag }: Omit<RuleFlowProps, 'total'>) {
  const [pointed, setPointed] = useState<Pointed>(null);
  const layout = layOutFlow(rules, groupBy);
  const isLit = (rule: FlowRule) => {
    if (!pointed) return rule.id === selectedId;
    return pointed.key === (pointed.type === 'rule' ? rule.id : targetKeyOf(rule, groupBy));
  };
  const hasLit = rules.some(isLit);

  return (
    <motion.div
      initial={false}
      animate={{ height: layout.height }}
      onPointerLeave={() => setPointed(null)}
      className="relative"
    >
      <svg
        aria-hidden
        viewBox={`0 0 100 ${layout.height}`}
        preserveAspectRatio="none"
        style={{ height: layout.height }}
        className="absolute top-0 left-[42%] w-[24%] overflow-visible"
      >
        {layout.rules.map((placed) => (
          <Ribbon
            key={placed.rule.id}
            placed={placed}
            tone={isLit(placed.rule) ? 'lit' : hasLit ? 'receding' : 'idle'}
          />
        ))}
      </svg>
      <ol aria-label="Rules">
        {layout.rules.map((placed) => (
          <FlowRow
            key={placed.rule.id}
            placed={placed}
            href={ruleHref(
              placed.rule.id === selectedId ? undefined : placed.rule.id,
              query,
              groupBy,
            )}
            target={targetName(placed.rule, groupBy)}
            isSelected={placed.rule.id === selectedId}
            onPoint={setPointed}
            drag={drag}
          />
        ))}
      </ol>
      <ul aria-label={GROUP_BY_LABELS[groupBy].plural}>
        <AnimatePresence initial={false}>
          {layout.targets.map((placed) => (
            <Target
              key={`${groupBy}:${placed.group.key}`}
              placed={placed}
              unset={GROUP_BY_LABELS[groupBy].unset}
              onPoint={setPointed}
            />
          ))}
        </AnimatePresence>
      </ul>
    </motion.div>
  );
}

/** What the Rule flows into, in full, e.g. `Food › Groceries`. */
function targetName(rule: FlowRule, by: RuleGroupBy): string {
  const ref = rule.grouping[by];
  if (!ref) return GROUP_BY_LABELS[by].unset;
  return ref.parent ? `${ref.parent} › ${ref.name}` : ref.name;
}

const RIBBON_TONES = {
  lit: { className: 'fill-accent stroke-accent', opacity: 0.8 },
  idle: { className: 'fill-rule-strong stroke-rule-strong', opacity: 0.6 },
  receding: { className: 'fill-rule-strong stroke-rule-strong', opacity: 0.4 },
} as const;

interface RibbonProps {
  placed: PlacedRule<RuleFlowItem>;
  tone: keyof typeof RIBBON_TONES;
}

/** Decorative: the row says its matches and what it flows into. */
function Ribbon({ placed, tone }: RibbonProps) {
  const { className, opacity } = RIBBON_TONES[tone];
  const { enabled } = placed.rule;
  return (
    <motion.path
      initial={false}
      animate={{ d: ribbonPath(placed), opacity }}
      vectorEffect="non-scaling-stroke"
      strokeWidth={1}
      strokeDasharray={enabled ? undefined : '4 4'}
      fillOpacity={enabled ? 1 : 0}
      className={`transition-colors ${className}`}
    />
  );
}

interface FlowRowProps {
  placed: PlacedRule<RuleFlowItem>;
  href: string;
  target: string;
  isSelected: boolean;
  onPoint: (pointed: Pointed) => void;
  drag: RuleFlowProps['drag'];
}

function FlowRow({ placed, href, target, isSelected, onPoint, drag }: FlowRowProps) {
  const { rule, top, height } = placed;
  const point = () => onPoint({ type: 'rule', key: rule.id });
  return (
    <motion.li
      data-rule-id={rule.id}
      initial={false}
      animate={{ y: top, height }}
      onPointerEnter={point}
      className="absolute top-0 left-0 w-[42%]"
    >
      <div
        {...drag.dropProps(rule.id)}
        className={`flex size-full items-center rounded-l-md border-r-2 ${
          isSelected
            ? `border-accent-ink ${LIST_ITEM_CLASS.selected}`
            : `border-rule-strong bg-surface ${LIST_ITEM_CLASS.idle}`
        } ${drag.dragged === rule.id ? 'opacity-50' : ''}`}
      >
        <span
          {...drag.handleProps(rule.id)}
          aria-label={`Drag ${rule.name}`}
          role="img"
          title="Drag to change the run order"
          className="hidden cursor-grab pl-2 text-faint select-none sm:block"
        >
          ⠿
        </span>
        <Link
          href={href}
          scroll={false}
          aria-current={isSelected ? 'page' : undefined}
          onFocus={point}
          onBlur={() => onPoint(null)}
          className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-sm"
        >
          <span
            title="Run order"
            className="hidden w-7 shrink-0 text-right text-xs text-muted tabular-nums sm:block"
          >
            #{rule.position}
          </span>
          <span
            title={rule.name}
            className={`min-w-0 flex-1 truncate ${rule.enabled ? 'font-medium' : 'text-muted'}`}
          >
            {rule.name}
            {!rule.enabled && <span className="sr-only"> (Disabled)</span>}
          </span>
          <span className="text-xs text-muted tabular-nums">
            <span className="sr-only">Matches: </span>
            {rule.matchCount}
          </span>
          <span className="sr-only">, sets {target}</span>
        </Link>
      </div>
    </motion.li>
  );
}

interface TargetProps {
  placed: PlacedTarget<RuleFlowItem>;
  unset: string;
  onPoint: (pointed: Pointed) => void;
}

function Target({ placed, unset, onPoint }: TargetProps) {
  const { group, top, height, matches } = placed;
  return (
    <motion.li
      initial={{ opacity: 0, x: 24, y: top, height }}
      animate={{ opacity: 1, x: 0, y: top, height }}
      exit={{ opacity: 0, x: 24 }}
      onPointerEnter={() => onPoint({ type: 'target', key: group.key })}
      className="absolute top-0 right-0 flex w-[34%] items-center gap-2 border-l-2 border-rule-strong pl-3 text-sm"
    >
      <span className="min-w-0 flex-1 leading-tight">
        {group.parent && <span className="block truncate text-xs text-muted">{group.parent}</span>}
        <span
          title={group.name ?? undefined}
          className={`block truncate ${group.name === null ? 'text-muted' : 'font-medium'}`}
        >
          {group.name ?? unset}
        </span>
      </span>
      <span className="font-display text-lg tabular-nums">
        <span className="sr-only">Matches: </span>
        {matches}
      </span>
    </motion.li>
  );
}

type ViewState = Pick<RuleFlowProps, 'groupBy' | 'selectedId' | 'query'>;

/** A GET form: the filter lives in the URL (`?q=`), like the grouping and the picked Rule. */
function FilterForm({ groupBy, selectedId, query }: ViewState) {
  return (
    <form role="search" action="/rules" className="flex min-w-0 flex-1 items-center gap-1">
      {selectedId && <input type="hidden" name="rule" value={selectedId} />}
      {groupBy !== 'category' && <input type="hidden" name="group" value={groupBy} />}
      <Input
        // Cleared or changed in the URL, the field follows.
        key={query}
        type="search"
        name="q"
        defaultValue={query}
        placeholder="Filter Rules, conditions, Categories…"
        aria-label="Filter Rules"
        className="min-w-0 flex-1 sm:max-w-80"
      />
      {query && (
        <Link href={ruleHref(selectedId, '', groupBy)} className={GHOST_BUTTON_CLASS}>
          Clear
        </Link>
      )}
    </form>
  );
}

function GroupByToggle({ groupBy, selectedId, query }: ViewState) {
  return (
    <div role="group" aria-label="Flow into" className={SEGMENTED_CONTROL_CLASS}>
      {(Object.keys(GROUP_BY_LABELS) as RuleGroupBy[]).map((by) => (
        <Link
          key={by}
          href={ruleHref(selectedId, query, by)}
          scroll={false}
          aria-current={by === groupBy ? 'true' : undefined}
          className={SEGMENT_CLASS[by === groupBy ? 'on' : 'off']}
        >
          {GROUP_BY_LABELS[by].option}
        </Link>
      ))}
    </div>
  );
}
