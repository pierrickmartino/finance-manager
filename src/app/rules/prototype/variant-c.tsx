'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import {
  BADGE_CLASS,
  CARD_CLASS,
  SECTION_TITLE_CLASS,
  SEGMENTED_CONTROL_CLASS,
} from '@/components/surface';
import { groupRules, type RuleGroupBy, type RuleGroup } from '../view';
import type { ProtoData, ProtoRule } from './model';
import { PartChip, RuleLinks, Switch } from './parts';

const ROW = 32;
const GAP = 4;
const GROUP_GAP = 14;
/** The thickest ribbon, in px; the busiest Rule gets it. */
const MAX_RIBBON = 56;
const LABELS: Record<RuleGroupBy, { option: string; unset: string }> = {
  category: { option: 'Category', unset: 'No Category' },
  payee: { option: 'Payee', unset: 'No Payee' },
};

type FlowRule = Omit<ProtoRule, 'conditions' | 'actions'> & {
  conditions: string[];
  actions: [];
};

interface PlacedRule {
  rule: FlowRule;
  top: number;
  height: number;
  ribbon: number;
  targetY: number;
}
interface PlacedGroup {
  group: RuleGroup<FlowRule>;
  top: number;
  height: number;
  total: number;
}

/** Rules stacked by what they set, so ribbons never cross; each target centred on its Rules. */
function layOut(rules: readonly FlowRule[], by: RuleGroupBy) {
  const busiest = Math.max(1, ...rules.map((rule) => rule.matchCount));
  const ribbonOf = (rule: FlowRule) =>
    rule.matchCount === 0 ? 1 : Math.max(2, (rule.matchCount / busiest) * MAX_RIBBON);
  const totalOf = (group: RuleGroup<FlowRule>) =>
    group.rules.reduce((sum, rule) => sum + rule.matchCount, 0);
  const groups = groupRules(rules, by).sort((a, b) =>
    a.name === null || b.name === null
      ? Number(a.name === null) - Number(b.name === null)
      : totalOf(b) - totalOf(a),
  );
  const placedRules: PlacedRule[] = [];
  const placedGroups: PlacedGroup[] = [];
  let y = 0;
  for (const group of groups) {
    const heights = group.rules.map((rule) => Math.max(ROW, ribbonOf(rule)));
    const span = heights.reduce((sum, height) => sum + height + GAP, -GAP);
    const ribbons = group.rules.reduce((sum, rule) => sum + ribbonOf(rule), 0);
    const height = Math.max(ROW, ribbons);
    const top = y + (span - height) / 2;
    placedGroups.push({ group, top, height, total: totalOf(group) });
    let from = y;
    let to = top + (height - ribbons) / 2;
    group.rules.forEach((rule, i) => {
      const ribbon = ribbonOf(rule);
      placedRules.push({ rule, top: from, height: heights[i]!, ribbon, targetY: to });
      from += heights[i]! + GAP;
      to += ribbon;
    });
    y += span + GROUP_GAP;
  }
  return { placedRules, placedGroups, height: Math.max(0, y - GROUP_GAP) };
}

function ribbonPath({ top, height, ribbon, targetY }: PlacedRule): string {
  const y0 = top + (height - ribbon) / 2;
  const y1 = targetY;
  return `M0 ${y0} C50 ${y0} 50 ${y1} 100 ${y1} L100 ${y1 + ribbon} C50 ${y1 + ribbon} 50 ${y0 + ribbon} 0 ${y0 + ribbon} Z`;
}

/** PROTOTYPE C, Flow: every Rule flows into what it sets, as thick as what it matches. */
export function VariantC({ rules }: ProtoData) {
  const [by, setBy] = useState<RuleGroupBy>('category');
  const [flipped, setFlipped] = useState<readonly string[]>([]);
  const [pointedKey, setPointedKey] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const flowRules = rules.map((rule): FlowRule => ({
    ...rule,
    enabled: flipped.includes(rule.id) ? !rule.enabled : rule.enabled,
    conditions: rule.words,
    actions: [],
  }));
  const { placedRules, placedGroups, height } = layOut(flowRules, by);
  const selected = flowRules.find((rule) => rule.id === selectedId);
  const activeKey = pointedKey ?? selectedId;
  const keyOf = (rule: FlowRule) => `group-${rule.grouping[by]?.id ?? ''}`;
  const isActive = (rule: FlowRule) => activeKey === rule.id || activeKey === keyOf(rule);
  const position = (id: string) => rules.findIndex((rule) => rule.id === id) + 1;
  const dim = (isOn: boolean) => (activeKey === null || isOn ? 1 : 0.55);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BySwitch by={by} onChange={setBy} />
        <p className="text-xs text-muted">
          Ribbons are as thick as the Transactions each Rule matches now. Dashed: disabled.
        </p>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <motion.div
          initial={false}
          animate={{ height }}
          onPointerLeave={() => setPointedKey(null)}
          className="relative"
        >
          <svg
            aria-hidden
            viewBox={`0 0 100 ${height}`}
            preserveAspectRatio="none"
            style={{ height }}
            className="absolute top-0 left-[42%] w-[24%] overflow-visible"
          >
            {placedRules.map((placed, i) => (
              <Ribbon
                key={placed.rule.id}
                placed={placed}
                index={i}
                isActive={isActive(placed.rule)}
                opacity={dim(isActive(placed.rule))}
              />
            ))}
          </svg>
          <ul aria-label="Rules">
            {placedRules.map(({ rule, top, height: rowHeight }) => (
              <motion.li
                key={rule.id}
                initial={false}
                animate={{ y: top, height: rowHeight, opacity: dim(isActive(rule)) }}
                className="absolute top-0 left-0 w-[42%]"
              >
                <button
                  type="button"
                  aria-pressed={selectedId === rule.id}
                  onPointerEnter={() => setPointedKey(rule.id)}
                  onFocus={() => setPointedKey(rule.id)}
                  onBlur={() => setPointedKey(null)}
                  onClick={() => setSelectedId(selectedId === rule.id ? null : rule.id)}
                  className={`flex size-full items-center gap-2 rounded-md border-r-2 px-2 text-left text-sm ${selectedId === rule.id ? 'border-accent-ink bg-accent-tint' : 'border-rule-strong bg-surface hover:bg-sunken'}`}
                >
                  <span className="hidden w-7 shrink-0 text-right text-xs text-muted tabular-nums sm:block">
                    #{position(rule.id)}
                  </span>
                  <span
                    className={`min-w-0 flex-1 truncate ${rule.enabled ? 'font-medium' : 'text-muted'}`}
                  >
                    {rule.name}
                  </span>
                  <span className="text-xs text-muted tabular-nums">
                    <span className="sr-only">Matches: </span>
                    {rule.matchCount}
                  </span>
                </button>
              </motion.li>
            ))}
          </ul>
          <ul aria-label={LABELS[by].option}>
            <AnimatePresence initial={false} mode="popLayout">
              {placedGroups.map(({ group, top, height: nodeHeight, total }) => {
                const key = `group-${group.key}`;
                const isOn = group.rules.some(isActive);
                return (
                  <motion.li
                    key={`${by}-${key}`}
                    initial={{ opacity: 0, x: 24, y: top, height: nodeHeight }}
                    animate={{ opacity: dim(isOn), x: 0, y: top, height: nodeHeight }}
                    exit={{ opacity: 0, x: 24 }}
                    onPointerEnter={() => setPointedKey(key)}
                    className="absolute top-0 right-0 flex w-[34%] items-center gap-2 border-l-2 border-rule-strong pl-3 text-sm"
                  >
                    <span className="min-w-0 flex-1 leading-tight">
                      {group.parent && (
                        <span className="block truncate text-xs text-muted">{group.parent}</span>
                      )}
                      <span
                        className={`block truncate ${group.name === null ? 'text-muted' : 'font-medium'}`}
                      >
                        {group.name ?? LABELS[by].unset}
                      </span>
                    </span>
                    <span className="font-display text-lg tabular-nums">{total}</span>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        </motion.div>
        <Inspector
          rule={selected}
          source={rules.find((rule) => rule.id === selectedId)}
          position={selectedId ? position(selectedId) : 0}
          onToggle={(id) =>
            setFlipped((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
          }
        />
      </div>
    </div>
  );
}

interface RibbonProps {
  placed: PlacedRule;
  index: number;
  isActive: boolean;
  opacity: number;
}

function Ribbon({ placed, index, isActive, opacity }: RibbonProps) {
  const { rule } = placed;
  const d = ribbonPath(placed);
  const tone = isActive ? 'fill-accent stroke-accent' : 'fill-rule-strong stroke-rule-strong';
  return (
    <motion.path
      initial={{ d, opacity: 0 }}
      animate={{ d, opacity: opacity * (isActive ? 0.8 : 0.6) }}
      transition={{
        opacity: { delay: opacity === 1 && !isActive ? Math.min(index * 0.015, 0.4) : 0 },
      }}
      vectorEffect="non-scaling-stroke"
      strokeWidth={1}
      strokeDasharray={rule.enabled ? undefined : '4 4'}
      className={`transition-colors ${tone}`}
      style={{ fillOpacity: rule.enabled ? 1 : 0 }}
    />
  );
}

function BySwitch({ by, onChange }: { by: RuleGroupBy; onChange: (by: RuleGroupBy) => void }) {
  return (
    <div role="group" aria-label="Flow into" className={SEGMENTED_CONTROL_CLASS}>
      {(Object.keys(LABELS) as RuleGroupBy[]).map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === by}
          onClick={() => onChange(value)}
          className={`relative rounded-md px-2.5 py-1 text-xs font-medium ${value === by ? 'text-on-ink' : 'text-ink-soft hover:text-ink'}`}
        >
          {value === by && (
            <motion.span layoutId="flow-by" className="absolute inset-0 rounded-md bg-ink" />
          )}
          <span className="relative">{LABELS[value].option}</span>
        </button>
      ))}
    </div>
  );
}

interface InspectorProps {
  rule: FlowRule | undefined;
  source: ProtoRule | undefined;
  position: number;
  onToggle: (id: string) => void;
}

function Inspector({ rule, source, position, onToggle }: InspectorProps) {
  return (
    <div className="sticky bottom-20 xl:top-6 xl:bottom-auto">
      <AnimatePresence mode="wait" initial={false}>
        {rule && source ? (
          <motion.article
            key={rule.id}
            aria-label={rule.name}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.14 }}
            className={`${CARD_CLASS} flex flex-col gap-4 p-4`}
          >
            <header className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className={`${SECTION_TITLE_CLASS} break-words`}>{rule.name}</h2>
                <p className="text-xs text-muted tabular-nums">
                  Runs #{position}, matches {rule.matchCount}
                </p>
              </div>
              <Switch
                isOn={rule.enabled}
                label={`${rule.name} enabled`}
                onToggle={() => onToggle(rule.id)}
              />
            </header>
            <ul aria-label="Conditions" className="flex flex-col items-start gap-1.5">
              {rule.words.map((words) => (
                <li key={words} className={BADGE_CLASS.neutral}>
                  {words}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-1">
              {rule.parts.map((part) => (
                <PartChip key={part.id} part={part} />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <RuleLinks rule={source} />
            </div>
          </motion.article>
        ) : (
          <motion.p
            key="none"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
            className="hidden text-sm text-muted xl:block"
          >
            Pick a Rule to see its conditions.
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
