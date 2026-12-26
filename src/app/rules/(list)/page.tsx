import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { EditDrawer } from '@/components/edit-drawer';
import { SECONDARY_BUTTON_CLASS } from '@/components/surface';
import { ADD_PARAM } from '@/lib/add-param';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import type { ServiceContext } from '@/server/services/context';
import { NotFoundError } from '@/server/services/errors';
import {
  countRuleMatches,
  listRules,
  suggestRuleFromTransaction,
  type RuleSuggestion,
} from '@/server/services/rules';
import { deleteRuleAction, reorderRulesAction, setRuleEnabledAction } from '../actions';
import { CreateRuleForm } from '../create-rule-form';
import { describeActions, describeCondition, describeGrouping } from '../describe';
import { EditRuleForm } from '../edit-rule-form';
import { loadRuleOptions } from '../load';
import { ruleToDraft } from '../rule-draft';
import type { RuleDetailRule } from '../rule-detail';
import { RulesWorkbench } from '../rules-workbench';
import { parseGroupBy } from '../view';

export const metadata: Metadata = { title: 'Rules · Finance Manager' };

interface RulesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const param = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : undefined;

/** The Rule a Transaction suggests, or none when it isn't one (any more). */
async function suggestFrom(
  ctx: ServiceContext,
  transactionId: string | undefined,
): Promise<RuleSuggestion | null> {
  if (!transactionId) return null;
  try {
    return await suggestRuleFromTransaction(ctx, transactionId);
  } catch (error: unknown) {
    if (error instanceof NotFoundError) return null;
    throw error;
  }
}

/**
 * Classification Rules (spec 69-82) as a flow (ADR-0051): every Rule on the left flows into the
 * Category or the Payee it sets (`?group=`), filtered by `?q=`, and the picked one (`?rule=`) is
 * spelled out beside it. A Rule is added from the Add button, in the Add drawer (`?add=rule`,
 * ADR-0046); `&fromTransaction=<id>` prefills it from that Transaction, and its apply preview
 * opens once it is created. The picked Rule is edited in the Edit drawer (`&edit=rule`, ADR-0058).
 */
export default async function RulesPage({ searchParams }: RulesPageProps) {
  const ctx = await getServiceContext();
  const params = await searchParams;
  const isAdding = param(params[ADD_PARAM]) === 'rule';
  const [rules, matchCounts, { names, options }, fmt, suggestion] = await Promise.all([
    listRules(ctx),
    countRuleMatches(ctx),
    loadRuleOptions(ctx),
    getFormatter(),
    isAdding ? suggestFrom(ctx, param(params.fromTransaction)) : null,
  ]);
  const rows: RuleDetailRule[] = rules.map((rule) => ({
    id: rule.id,
    name: rule.name,
    enabled: rule.enabled,
    conditions: rule.conditions.map((condition) => describeCondition(condition, names, fmt)),
    actions: describeActions(rule.actions, names),
    grouping: describeGrouping(rule.actions, names),
    matchCount: matchCounts[rule.id] ?? 0,
    toggle: setRuleEnabledAction.bind(null, rule.id, !rule.enabled),
    remove: deleteRuleAction.bind(null, rule.id),
  }));
  const open = rules.find((rule) => rule.id === param(params.rule));
  const enabled = rows.filter((row) => row.enabled).length;

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title="Rules"
        context={
          <p>
            {rows.length} Rule{rows.length === 1 ? '' : 's'}, {enabled} enabled
          </p>
        }
        secondary={
          rows.length > 0 && (
            <Link href="/rules/apply" className={`touch-target ${SECONDARY_BUTTON_CLASS}`}>
              Apply all Rules
            </Link>
          )
        }
        primary={<AddButton choices={[{ kind: 'rule', item: 'Rule' }]} />}
      />
      <RulesWorkbench
        rules={rows}
        query={param(params.q) ?? ''}
        groupBy={parseGroupBy(param(params.group))}
        ruleId={param(params.rule)}
        reorder={reorderRulesAction}
      />
      <p className="max-w-2xl text-xs text-muted">
        Rules run top to bottom on imports and Manual transactions: per field the first match wins,
        Tags add up, and fields you edited by hand are never changed.
      </p>
      <AddDrawer
        kind="rule"
        title="Add Rule"
        description={
          suggestion
            ? 'Prefilled from the Transaction. Once added, preview applying it to the Transactions it matches.'
            : 'Classifies imports and Manual transactions: when all its conditions match, it sets what it says.'
        }
        ownParams={['fromTransaction']}
      >
        <CreateRuleForm
          // A Rule from another Transaction starts from its own suggestion.
          key={param(params.fromTransaction) ?? ''}
          initial={ruleToDraft(suggestion, fmt)}
          options={options}
          isFromTransaction={suggestion !== null}
        />
      </AddDrawer>
      {open && (
        <EditDrawer
          kind="rule"
          title="Edit Rule"
          description="Saving changes future imports and Manual transactions only."
        >
          <EditRuleForm
            key={open.id}
            ruleId={open.id}
            initial={ruleToDraft(open, fmt)}
            options={options}
          />
        </EditDrawer>
      )}
    </section>
  );
}
