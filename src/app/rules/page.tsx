import type { Metadata } from 'next';
import Link from 'next/link';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { GHOST_BUTTON_CLASS, PAGE_TITLE_CLASS } from '@/components/surface';
import { TitleRow } from '@/components/title-row';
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
import { deleteRuleAction, reorderRulesAction, setRuleEnabledAction } from './actions';
import { CreateRuleForm } from './create-rule-form';
import { VARIANT_KEYS } from './prototype/model';
import { PrototypeSwitcher } from './prototype/prototype-switcher';
import { RulesPrototype } from './prototype/rules-prototype';
import { toPrototype } from './prototype/to-prototype';
import { describeActions, describeCondition, describeGrouping } from './describe';
import { loadRuleOptions } from './load';
import { ruleToDraft } from './rule-draft';
import type { RuleDetailRule } from './rule-detail';
import { RulesWorkbench } from './rules-workbench';
import { parseGroupBy } from './view';
import { NavTransition } from '@/components/nav-transition';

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
 * Classification Rules (spec 69-82) as master / detail: the Rules grouped by Payee or Category
 * on the left (`?group=`), filtered by `?q=`, and the selected one (`?rule=`, else the first
 * shown) on the right. A Rule is added from the Add button, in the Add drawer (`?add=rule`,
 * ADR-0046); `&fromTransaction=<id>` prefills it from that Transaction, and its apply preview
 * opens once it is created.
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
  // PROTOTYPE (see ./prototype/model.ts): `?variant=A|B|C` swaps the rendering, never in production.
  const isPrototyping = process.env.NODE_ENV !== 'production' && rows.length > 0;
  const variant = isPrototyping
    ? (VARIANT_KEYS.find((key) => key === param(params.variant)) ?? null)
    : null;
  const enabled = rows.filter((row) => row.enabled).length;

  return (
    <NavTransition>
      <section className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <TitleRow
            aside={
              <div className="flex items-center gap-2">
                {rows.length > 0 && (
                  <Link href="/rules/apply" className={GHOST_BUTTON_CLASS}>
                    Apply all Rules
                  </Link>
                )}
                <AddButton choices={[{ kind: 'rule', item: 'Rule' }]} />
              </div>
            }
          >
            <h1 className={PAGE_TITLE_CLASS}>Rules</h1>
          </TitleRow>
          <p className="max-w-2xl text-sm text-muted">
            {rows.length} Rule{rows.length === 1 ? '' : 's'}, {enabled} enabled. They run top to
            bottom on imports and Manual transactions: per field the first match wins, Tags add up,
            and fields you edited by hand are never changed.
          </p>
        </header>
        {variant ? (
          <RulesPrototype variant={variant} data={await toPrototype(ctx, rules, rows, names)} />
        ) : (
          <RulesWorkbench
            // A new list from the server (added, removed or toggled Rules) resets the run order.
            key={rows.map((row) => `${row.id}:${row.enabled}`).join()}
            rules={rows}
            query={param(params.q) ?? ''}
            groupBy={parseGroupBy(param(params.group))}
            ruleId={param(params.rule)}
            reorder={reorderRulesAction}
          />
        )}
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
        {isPrototyping && <PrototypeSwitcher current={variant} />}
      </section>
    </NavTransition>
  );
}
