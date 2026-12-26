import { TEXT_LINK_CLASS } from '@/components/surface';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { historyHref } from '@/app/history/history-table';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { namedMetadata } from '@/server/page-metadata';
import type { ServiceContext } from '@/server/services/context';
import { NotFoundError } from '@/server/services/errors';
import { getRule, type Rule } from '@/server/services/rules';
import { updateRuleAction } from '../actions';
import { loadRuleOptions } from '../load';
import { ruleToDraft } from '../rule-draft';
import { EditRuleForm } from '../rule-form';
import { NavTransition } from '@/components/nav-transition';

interface EditRulePageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: EditRulePageProps): Promise<Metadata> {
  const { id } = await params;
  return namedMetadata(async () => (await getRule(await getServiceContext(), id)).name);
}

async function loadRule(ctx: ServiceContext, id: string): Promise<Rule> {
  try {
    return await getRule(ctx, id);
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

export default async function EditRulePage({ params }: EditRulePageProps) {
  const { id } = await params;
  const ctx = await getServiceContext();
  const [rule, { options }, fmt] = await Promise.all([
    loadRule(ctx, id),
    loadRuleOptions(ctx),
    getFormatter(),
  ]);
  return (
    <NavTransition>
      <section className="flex flex-col gap-6">
        <PageHeader
          title={rule.name}
          context={
            <p>
              <Link
                href={historyHref({ entityType: 'rule', entityId: rule.id })}
                className={TEXT_LINK_CLASS}
              >
                Rule History
              </Link>
              {' · '}
              <Link
                href={historyHref({ actorType: 'rule', actorId: rule.id })}
                className={TEXT_LINK_CLASS}
              >
                Changes made by this Rule
              </Link>
            </p>
          }
        />
        <EditRuleForm
          initial={ruleToDraft(rule, fmt)}
          options={options}
          action={updateRuleAction.bind(null, rule.id)}
        />
        <p className="text-xs text-muted">
          Saving changes this Rule for future imports and Manual transactions only.
        </p>
      </section>
    </NavTransition>
  );
}
