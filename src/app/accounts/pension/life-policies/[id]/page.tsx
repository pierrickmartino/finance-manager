import { OpeningPageLink } from '@/components/opening-page-link';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { EditButton } from '@/components/edit-button';
import { EditDrawer } from '@/components/edit-drawer';
import { RecordDatedValueForm } from '@/components/dated-values/dated-value-forms';
import { DatedValuesSection } from '@/components/dated-values/dated-values-section';
import { NavTransition } from '@/components/nav-transition';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { tiedTo3aLabel } from '@/lib/pension/types';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { namedMetadata } from '@/server/page-metadata';
import { loadDataStart } from '@/server/services/analytics/data-start';
import { NotFoundError } from '@/server/services/errors';
import { swissToday } from '@/server/services/fx/dates';
import { getLifePolicy, listHolders, type LifePolicyDetail } from '@/server/services/pension';
import {
  deleteLifePolicyAction,
  deleteLifePolicyValueAction,
  recordLifePolicyValueAction,
  updateLifePolicyValueAction,
} from '../../actions';
import { DeleteHeldAssetButton } from '../../held-asset-forms';
import { EditLifePolicyForm } from '../../life-policy-forms';
import { ValueToday } from '../../value-today';
import { SURRENDER_VALUE_NOUN } from '../../view';

interface LifePolicyPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: LifePolicyPageProps): Promise<Metadata> {
  const { id } = await params;
  return namedMetadata(async () => {
    const lifePolicy = await getLifePolicy(await getServiceContext(), id, { date: swissToday() });
    return lifePolicy.name;
  });
}

async function loadLifePolicy(id: string): Promise<LifePolicyDetail> {
  try {
    return await getLifePolicy(await getServiceContext(), id, { date: swissToday() });
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/**
 * A Life policy's page (ADR-0048), as a Pension asset's: its surrender value today with that
 * value's date, then every value, newest first, each with its change since the one before, to edit
 * and delete. A value is added from the Add button, in the Add drawer (`?add=life-policy-value`,
 * ADR-0046).
 */
export default async function LifePolicyPage({ params, searchParams }: LifePolicyPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const ctx = await getServiceContext();
  const [lifePolicy, holders, { accountData }, fmt] = await Promise.all([
    loadLifePolicy(id),
    listHolders(ctx),
    loadDataStart(ctx),
    getFormatter(),
  ]);

  return (
    <NavTransition>
      <section className="flex flex-col gap-6">
        <PageHeader
          title={lifePolicy.name}
          back={<OpeningPageLink params={query} />}
          context={
            <p>
              Life policy, {tiedTo3aLabel(lifePolicy.isTiedTo3a)} · {lifePolicy.holderName}
            </p>
          }
          secondary={
            <EditButton kind="life-policy" isInHeader label={`Edit ${lifePolicy.name}`}>
              Edit
            </EditButton>
          }
          primary={
            <AddButton choices={[{ kind: 'life-policy-value', item: SURRENDER_VALUE_NOUN }]} />
          }
        />
        <ValueToday label="Surrender value today, before tax" asset={lifePolicy} fmt={fmt} />
        <DatedValuesSection
          noun={SURRENDER_VALUE_NOUN}
          values={lifePolicy.values}
          update={updateLifePolicyValueAction}
          remove={deleteLifePolicyValueAction}
          fmt={fmt}
        />
        <EditDrawer
          kind="life-policy"
          title="Edit Life policy"
          deletion={
            <DeleteHeldAssetButton
              item="Life policy"
              name={lifePolicy.name}
              noun={SURRENDER_VALUE_NOUN}
              action={deleteLifePolicyAction.bind(null, lifePolicy.id)}
            />
          }
        >
          <EditLifePolicyForm lifePolicy={lifePolicy} holders={holders} />
        </EditDrawer>
        <AddDrawer
          kind="life-policy-value"
          title={`Add ${SURRENDER_VALUE_NOUN}`}
          description={`What ${lifePolicy.name} would pay if surrendered on a date, in ${BASE_CURRENCY} before tax.`}
        >
          <RecordDatedValueForm
            noun={SURRENDER_VALUE_NOUN}
            asset={{ label: 'Life policy', name: lifePolicy.name }}
            action={recordLifePolicyValueAction.bind(null, lifePolicy.id)}
            dateHint={firstDateHint(lifePolicy, accountData, fmt)}
            hint="The surrender value from its certificate, never the insured sum. Zero closes it and keeps its history."
          />
        </AddDrawer>
      </section>
    </NavTransition>
  );
}

/**
 * Suggests dating the first value from when the records start, so that a policy held before then
 * does not read as a gain later on (ADR-0048). Nothing once it has a value, or with no records.
 */
function firstDateHint(
  { values }: LifePolicyDetail,
  recordsStart: string | null,
  fmt: Formatter,
): string | undefined {
  if (values.length > 0 || recordsStart === null) return undefined;
  return `Start with its surrender value on ${fmt.date(recordsStart)}, when your records start.`;
}
