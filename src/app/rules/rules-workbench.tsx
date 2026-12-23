'use client';

import { motion, MotionConfig, useReducedMotion } from 'motion/react';
import { FieldError } from '@/components/form';
import { ScrollIntoViewOnPhone } from '@/components/scroll-into-view-on-phone';
import { RuleDetail, type RuleDetailRule } from './rule-detail';
import { RuleFlow } from './rule-flow';
import { useRuleOrder, type ReorderAction } from './use-rule-order';
import { filterRules, type RuleGroupBy } from './view';

const SPRING = { type: 'spring', stiffness: 320, damping: 34 } as const;
const STILL = { duration: 0 } as const;

interface RulesWorkbenchProps {
  /** Every Rule, in run order. */
  rules: RuleDetailRule[];
  query: string;
  groupBy: RuleGroupBy;
  /** The Rule the URL names (`?rule=`), if any. */
  ruleId: string | undefined;
  reorder: ReorderAction;
}

/**
 * The Rules as a flow into what they set (`?group=`, filtered by `?q=`), the picked one
 * (`?rule=`, even when the filter hides it) spelled out beside it. Both sides share the run
 * order, so moving a Rule from the detail pane renumbers it in the flow at once.
 */
export function RulesWorkbench({ rules, query, groupBy, ruleId, reorder }: RulesWorkbenchProps) {
  const isReduced = useReducedMotion();
  const ruleOrder = useRuleOrder(
    rules.map((rule) => rule.id),
    reorder,
  );
  const byId = new Map(rules.map((rule) => [rule.id, rule]));
  const ordered = ruleOrder.order
    .map((id) => byId.get(id))
    .filter((rule): rule is RuleDetailRule => rule !== undefined);
  const positionOf = (id: string) => ruleOrder.order.indexOf(id);
  const selected = ruleId === undefined ? undefined : byId.get(ruleId);

  return (
    // Every movement below takes this transition, so reduced motion stills them all, sizes included.
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-2">
          {ruleOrder.error && <FieldError message={ruleOrder.error} />}
          <RuleFlow
            rules={filterRules(ordered, query).map((rule) => ({
              ...rule,
              position: positionOf(rule.id) + 1,
            }))}
            groupBy={groupBy}
            total={rules.length}
            selectedId={selected?.id}
            query={query}
            drag={ruleOrder}
          />
        </div>
        {selected ? (
          <motion.div
            key={selected.id}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            className="min-w-0 scroll-mt-4 md:sticky md:top-6"
          >
            <ScrollIntoViewOnPhone isActive />
            <RuleDetail
              rule={selected}
              position={positionOf(selected.id)}
              total={ordered.length}
              isPending={ruleOrder.isPending}
              moveBy={ruleOrder.moveBy}
            />
          </motion.div>
        ) : (
          rules.length > 0 && (
            <p className="hidden text-sm text-muted md:block">
              Pick a Rule to see its conditions and change it.
            </p>
          )
        )}
      </div>
    </MotionConfig>
  );
}
