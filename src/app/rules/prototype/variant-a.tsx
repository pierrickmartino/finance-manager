'use client';

import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react';
import { useDeferredValue, useMemo, useState } from 'react';
import { RollingAmount } from '@/components/rolling-amount';
import {
  BADGE_CLASS,
  DOCK_CLASS,
  GHOST_BUTTON_CLASS,
  GROUP_LABEL_CLASS,
  SMALL_BUTTON_CLASS,
} from '@/components/surface';
import { Input } from '@/components/ui/input';
import { filterRules, moved } from '../view';
import { replay, type ProtoData, type ProtoRule, type Reach } from './model';
import { PartChip, RuleLinks, Switch } from './parts';

const ROW_GRID =
  'grid grid-cols-[1.25rem_2rem_minmax(0,1fr)_2.25rem] items-center gap-x-3 md:grid-cols-[1.25rem_2rem_minmax(0,5fr)_minmax(0,4fr)_9rem_2.25rem]';

/** PROTOTYPE A, Run order: one sortable list; moving a Rule shows at once what it would change. */
export function VariantA({ rules, transactions }: ProtoData) {
  const savedOrder = rules.map((rule) => rule.id);
  const [order, setOrder] = useState(savedOrder);
  const [flipped, setFlipped] = useState<readonly string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const current = useMemo(() => {
    const byId = new Map(rules.map((rule) => [rule.id, rule]));
    return order.map((id) => {
      const rule = byId.get(id)!;
      return flipped.includes(id) ? { ...rule, enabled: !rule.enabled } : rule;
    });
  }, [rules, order, flipped]);
  const deferred = useDeferredValue(current);
  const before = useMemo(() => replay(rules, transactions), [rules, transactions]);
  const after = useMemo(() => replay(deferred, transactions), [deferred, transactions]);
  const changed = after.outcomes.filter((one, i) => one !== before.outcomes[i]).length;
  const isDirty = flipped.length > 0 || order.some((id, i) => id !== savedOrder[i]);

  const shown = filterRules(
    current.map((rule) => ({
      ...rule,
      conditions: rule.words,
      actions: rule.parts.map(({ kind, name }) => ({ kind, label: name })),
      rule,
    })),
    query,
  ).map((item) => item.rule);
  const isFiltered = query.trim() !== '';
  const step = (id: string, delta: -1 | 1) => {
    const target = order[order.indexOf(id) + delta];
    if (target) setOrder(moved(order, id, target));
  };
  const putBack = () => {
    setOrder(savedOrder);
    setFlipped([]);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter Rules, conditions, Categories…"
          aria-label="Filter Rules"
          className="w-full sm:w-80"
        />
        <p className="text-xs text-muted">
          {isFiltered
            ? `${shown.length} of ${rules.length} Rules. Clear the filter to drag.`
            : `Counts are over the latest ${transactions.length} Transactions, as if newly imported.`}
        </p>
      </div>

      <EffectBar
        isShown={isDirty}
        changed={changed}
        total={transactions.length}
        onPutBack={putBack}
      />

      <div>
        <div className={`${ROW_GRID} ${GROUP_LABEL_CLASS} border-b border-rule-strong pb-2`}>
          <span />
          <span className="text-right">Run</span>
          <span>Rule</span>
          <span className="hidden md:block">Sets</span>
          <span className="hidden text-right md:block">Decides / matches</span>
          <span />
        </div>
        <Reorder.Group axis="y" values={order} onReorder={setOrder} aria-label="Rules in run order">
          <AnimatePresence initial={false}>
            {shown.map((rule) => (
              <RuleRow
                key={rule.id}
                rule={rule}
                position={order.indexOf(rule.id)}
                total={order.length}
                reach={after.reach.get(rule.id)!}
                sampleSize={transactions.length}
                canDrag={!isFiltered}
                isOpen={openId === rule.id}
                onToggleOpen={() => setOpenId(openId === rule.id ? null : rule.id)}
                onToggle={() =>
                  setFlipped((ids) =>
                    ids.includes(rule.id) ? ids.filter((id) => id !== rule.id) : [...ids, rule.id],
                  )
                }
                onStep={(delta) => step(rule.id, delta)}
              />
            ))}
          </AnimatePresence>
        </Reorder.Group>
        {shown.length === 0 && (
          <p className="py-6 text-sm text-muted">No Rule matches “{query}”.</p>
        )}
      </div>
    </div>
  );
}

interface EffectBarProps {
  isShown: boolean;
  changed: number;
  total: number;
  onPutBack: () => void;
}

function EffectBar({ isShown, changed, total, onPutBack }: EffectBarProps) {
  return (
    <div className="pointer-events-none sticky top-3 z-20 flex justify-center">
      <AnimatePresence>
        {isShown && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -16, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -16, height: 0 }}
            className={`${DOCK_CLASS} pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1 px-3`}
          >
            <span>
              <span className="font-display text-lg">
                <RollingAmount text={String(changed)} />
              </span>{' '}
              of {total} Transactions would be classified differently
            </span>
            <button type="button" className={GHOST_BUTTON_CLASS} onClick={onPutBack}>
              Put back
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface RuleRowProps {
  rule: ProtoRule;
  position: number;
  total: number;
  reach: Reach;
  sampleSize: number;
  canDrag: boolean;
  isOpen: boolean;
  onToggleOpen: () => void;
  onToggle: () => void;
  onStep: (delta: -1 | 1) => void;
}

function RuleRow(props: RuleRowProps) {
  const { rule, position, reach, sampleSize, canDrag, isOpen, onToggleOpen, onToggle } = props;
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={rule.id}
      dragListener={false}
      dragControls={controls}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      whileDrag={{ scale: 1.015, backgroundColor: 'var(--color-sunken)', zIndex: 10 }}
      className="relative rounded-md border-b border-rule"
    >
      <div className={`${ROW_GRID} py-2.5`}>
        <span
          aria-hidden
          title={canDrag ? 'Drag to change the run order' : undefined}
          onPointerDown={(event) => {
            if (canDrag) controls.start(event);
          }}
          className={`touch-none text-center select-none ${canDrag ? 'cursor-grab text-muted active:cursor-grabbing' : 'text-faint'}`}
        >
          ⠿
        </span>
        <span className="text-right text-sm text-muted">
          <RollingAmount text={String(position + 1)} />
        </span>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggleOpen}
          className={`min-w-0 text-left transition-opacity ${rule.enabled ? '' : 'opacity-60'}`}
        >
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{rule.name}</span>
            <ReachBadge rule={rule} reach={reach} />
          </span>
          <span className="block truncate text-xs text-muted">{rule.words.join(' and ')}</span>
        </button>
        <span className="hidden min-w-0 gap-1 overflow-hidden md:flex">
          {rule.parts.map((part) => (
            <PartChip key={part.id} part={part} />
          ))}
        </span>
        <ReachMeter reach={reach} sampleSize={sampleSize} />
        <Switch isOn={rule.enabled} label={`${rule.name} enabled`} onToggle={onToggle} />
      </div>
      <AnimatePresence initial={false}>{isOpen && <RowDetail {...props} />}</AnimatePresence>
    </Reorder.Item>
  );
}

function ReachBadge({ rule, reach }: { rule: ProtoRule; reach: Reach }) {
  if (!rule.enabled) return <span className={BADGE_CLASS.neutral}>Disabled</span>;
  if (reach.matched > 0 && reach.decided === 0) {
    return <span className={`${BADGE_CLASS.warning} whitespace-nowrap`}>Always overruled</span>;
  }
  if (rule.matchCount === 0) {
    return <span className={`${BADGE_CLASS.neutral} whitespace-nowrap`}>Matches nothing</span>;
  }
  return null;
}

/** What it matches as a quiet bar, what it decides as the solid part of it. */
function ReachMeter({ reach, sampleSize }: { reach: Reach; sampleSize: number }) {
  const width = (count: number) => `${(count / Math.max(1, sampleSize)) * 100}%`;
  return (
    <span className="hidden flex-col items-end gap-1 md:flex">
      <span className="text-sm tabular-nums">
        <RollingAmount text={String(reach.decided)} />
        <span className="text-muted"> / {reach.matched}</span>
      </span>
      <span aria-hidden className="relative h-1 w-full overflow-hidden rounded-full bg-sunken">
        <motion.span
          initial={false}
          animate={{ width: width(reach.matched) }}
          className="absolute inset-y-0 right-0 bg-rule-strong"
        />
        <motion.span
          initial={false}
          animate={{ width: width(reach.decided) }}
          className="absolute inset-y-0 right-0 bg-ink-soft"
        />
      </span>
    </span>
  );
}

function RowDetail({ rule, position, total, reach, onStep }: RuleRowProps) {
  const overruled = reach.matched - reach.decided;
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      className="overflow-hidden"
    >
      <div className="flex flex-col gap-3 pr-2 pb-4 pl-[4.75rem] text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted">When</span>
          {rule.words.map((words) => (
            <span key={words} className={BADGE_CLASS.neutral}>
              {words}
            </span>
          ))}
          <span className="text-muted">set</span>
          {rule.parts.map((part) => (
            <PartChip key={part.id} part={part} />
          ))}
        </div>
        <p className="text-muted">
          {rule.matchCount} matches of all time.
          {overruled > 0 && ` Earlier Rules overrule it on ${overruled} of the latest ones.`}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <RuleLinks rule={rule} />
          <button
            type="button"
            className={SMALL_BUTTON_CLASS}
            disabled={position === 0}
            onClick={() => onStep(-1)}
          >
            Run earlier ↑
          </button>
          <button
            type="button"
            className={SMALL_BUTTON_CLASS}
            disabled={position === total - 1}
            onClick={() => onStep(1)}
          >
            Run later ↓
          </button>
        </div>
      </div>
    </motion.div>
  );
}
